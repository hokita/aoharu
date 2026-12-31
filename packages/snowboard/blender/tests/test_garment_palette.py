import unittest

import bmesh
import bpy
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.garment_palette import garment_samples

BODY_SIZE = 100
GARMENT_SIZE = 50


def plane(name, x, flip=False):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    bmesh.ops.create_grid(bm, x_segments=2, y_segments=2, size=0.5, matrix=Matrix.Translation((x, 0.5, 0)), calc_uvs=True)
    if flip:
        for face in bm.faces:
            for loop in face.loops:
                loop[uv_layer].uv.x = 1 - loop[uv_layer].uv.x
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def textured(obj, size):
    material = bpy.data.materials.new(obj.name)
    material.use_nodes = True
    node = material.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = bpy.data.images.new(f'{obj.name}_base', size, size)
    material.node_tree.links.new(node.outputs['Color'], material.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    obj.data.materials.append(material)
    return obj


class GarmentSamples(unittest.TestCase):
    def test_a_body_texel_lands_on_the_matching_texel_of_the_garment_under_it(self):
        reset_scene()
        body = plane('body', 0.5)
        jacket = textured(plane('jacket', 0.5, flip=True), GARMENT_SIZE)
        samples = {'width': BODY_SIZE, 'height': BODY_SIZE, 'regions': {'jacket': [[20, 30]]}}
        moved = garment_samples(body, {'jacket': jacket}, samples)
        region = moved['jacket']
        self.assertEqual(region['material'], 'jacket')
        self.assertEqual((region['width'], region['height']), (GARMENT_SIZE, GARMENT_SIZE))
        x, y = region['points'][0]
        self.assertAlmostEqual(x, GARMENT_SIZE - 1 - 10, delta=1)
        self.assertAlmostEqual(y, 15, delta=1)

    def test_a_region_keeps_the_points_of_the_garment_most_of_them_land_on(self):
        reset_scene()
        body = textured(plane('body', 0.5), BODY_SIZE)
        body.data.transform(Matrix.Scale(2, 4, (1, 0, 0)))
        jacket = textured(plane('jacket', 0.5), GARMENT_SIZE)
        pants = textured(plane('pants', 1.5), GARMENT_SIZE)
        samples = {'width': BODY_SIZE, 'height': BODY_SIZE, 'regions': {'pants': [[60, 50], [70, 50], [90, 50], [10, 50]]}}
        moved = garment_samples(body, {'jacket': jacket, 'pants': pants}, samples)
        self.assertEqual(moved['pants']['material'], 'pants')
        self.assertEqual(len(moved['pants']['points']), 3)


if __name__ == '__main__':
    unittest.main()
