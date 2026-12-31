import json
import pathlib
import struct
import tempfile
import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.export import export_glb
from common.scene import reset_scene
from meshy_rider.dress import import_garments
from meshy_rider.garment_source import export
from meshy_rider.hair_mask import HAIR_MASK, hair_mask, mark_hair
from meshy_rider.hair_tone import clear_hair_occlusion

ORM_SIZE = 16


def two_pieces():
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.1, matrix=Matrix.Translation((-0.3, 0, 0)))
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.1, matrix=Matrix.Translation((0.3, 0, 0)))
    mesh = bpy.data.meshes.new('head')
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new('head', mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def hair_faces(obj):
    return {p.index for p in obj.data.polygons if p.center.x > 0}


def glb_attributes(path):
    data = path.read_bytes()
    length = struct.unpack('<I', data[12:16])[0]
    document = json.loads(data[20:20 + length])
    return [set(primitive['attributes']) for mesh in document['meshes'] for primitive in mesh['primitives']]


def with_orm(obj, occlusion):
    obj.data.uv_layers.new(name='UVMap')
    for loop, uv in zip(obj.data.loops, obj.data.uv_layers.active.data):
        point = obj.data.vertices[loop.vertex_index].co
        uv.uv = (0.5 + point.x, 0.5 + point.y)
    image = bpy.data.images.new(f'{obj.name}_orm', ORM_SIZE, ORM_SIZE)
    pixels = np.full((ORM_SIZE, ORM_SIZE, 4), 1.0, np.float32)
    pixels[..., 0] = occlusion
    pixels[..., 1] = 0.6
    image.pixels.foreach_set(pixels.ravel())
    return image


class MarkHair(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.head = two_pieces()
        mark_hair(self.head, hair_faces(self.head))

    def test_hair_vertices_read_one_and_face_vertices_zero(self):
        mask = hair_mask(self.head)
        for vert in self.head.data.vertices:
            self.assertEqual(mask[vert.index], 1.0 if vert.co.x > 0 else 0.0)

    def test_the_garment_export_carries_the_mask_and_the_import_reads_it_back(self):
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder) / 'garments.glb'
            export([self.head], path)
            self.assertIn(HAIR_MASK, glb_attributes(path)[0])
            reset_scene()
            head = import_garments(path)['head']
            self.assertEqual(sorted(set(hair_mask(head))), [0.0, 1.0])

    def test_the_rider_export_carries_the_mask(self):
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder) / 'rider.glb'
            export_glb(path)
            self.assertIn(HAIR_MASK, glb_attributes(path)[0])


class ClearHairOcclusion(unittest.TestCase):
    def test_hair_texels_lose_their_occlusion_and_keep_their_roughness(self):
        reset_scene()
        head = two_pieces()
        image = with_orm(head, 0.4)
        clear_hair_occlusion(head, hair_faces(head))
        pixels = np.array(image.pixels[:], np.float32).reshape(ORM_SIZE, ORM_SIZE, 4)
        right, left = pixels[ORM_SIZE // 2, -3], pixels[ORM_SIZE // 2, 2]
        self.assertAlmostEqual(float(right[0]), 1.0, places=5)
        self.assertAlmostEqual(float(right[1]), 0.6, places=5)
        self.assertAlmostEqual(float(left[0]), 0.4, places=5)


if __name__ == '__main__':
    unittest.main()
