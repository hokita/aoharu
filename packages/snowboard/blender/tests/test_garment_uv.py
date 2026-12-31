import json
import pathlib
import unittest

import bmesh
import bpy
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.garment_uv import unwrap_garment, unwrap_head

FACE_SCALE = 2.0
TEMPLE_STRAND = pathlib.Path(__file__).parent / 'fixtures' / 'temple_strand.json'
COLLAPSED_SHARE = 0.01


def sphere(name, z=0.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=0.1, matrix=Matrix.Translation((0, 0, z)))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def uv_area(obj, faces):
    uv = obj.data.uv_layers.active.data
    total = 0.0
    for index in faces:
        polygon = obj.data.polygons[index]
        points = [uv[i].uv for i in polygon.loop_indices]
        total += sum(abs((points[k] - points[0]).cross(points[k + 1] - points[0])) / 2 for k in range(1, len(points) - 1))
    return total


def with_temple_strand(obj):
    strand = json.loads(TEMPLE_STRAND.read_text())
    first = len(obj.data.polygons)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    verts = [bm.verts.new(point) for point in strand['vertices']]
    for face in strand['faces']:
        bm.faces.new([verts[i] for i in face])
    bm.to_mesh(obj.data)
    bm.free()
    return range(first, len(obj.data.polygons))


def densities(obj):
    return [uv_area(obj, [p.index]) / p.area for p in obj.data.polygons]


def inside_unit_square(obj):
    return all(-1e-6 <= c <= 1 + 1e-6 for loop in obj.data.uv_layers.active.data for c in loop.uv)


class UnwrapGarment(unittest.TestCase):
    def test_lays_every_face_inside_the_texture(self):
        reset_scene()
        obj = sphere('jacket')
        unwrap_garment(obj)
        self.assertTrue(inside_unit_square(obj))
        self.assertGreater(uv_area(obj, range(len(obj.data.polygons))), 0.3)


class UnwrapHead(unittest.TestCase):
    def test_skin_gets_more_texels_per_area_than_hair(self):
        reset_scene()
        obj = sphere('head')
        skin = {p.index for p in obj.data.polygons if p.center.y < -0.05}
        hair = [p.index for p in obj.data.polygons if p.index not in skin]
        unwrap_head(obj, skin, FACE_SCALE)
        self.assertTrue(inside_unit_square(obj))
        area = {p.index: p.area for p in obj.data.polygons}
        skin_density = uv_area(obj, skin) / sum(area[i] for i in skin)
        hair_density = uv_area(obj, hair) / sum(area[i] for i in hair)
        self.assertGreater(skin_density / hair_density, FACE_SCALE ** 2 * 0.7)


    def test_thousands_of_strand_islands_still_fill_the_texture(self):
        reset_scene()
        bm = bmesh.new()
        for row in range(70):
            for col in range(70):
                bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.004, matrix=Matrix.Translation((col * 0.01, row * 0.01, 0)))
        mesh = bpy.data.meshes.new('head')
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new('head', mesh)
        bpy.context.scene.collection.objects.link(obj)
        unwrap_head(obj, set(), FACE_SCALE)
        self.assertTrue(inside_unit_square(obj))
        self.assertGreater(uv_area(obj, range(len(obj.data.polygons))), 0.25)


    def test_a_loose_strand_in_the_face_set_keeps_its_texels(self):
        reset_scene()
        obj = sphere('head', z=1.5)
        skin = set(range(len(obj.data.polygons))) | set(with_temple_strand(obj))
        unwrap_head(obj, skin, FACE_SCALE)
        found = sorted(densities(obj))
        self.assertGreater(found[0], found[len(found) // 2] * COLLAPSED_SHARE)


if __name__ == '__main__':
    unittest.main()
