import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.garment_bake import bake_from, bake_margin, bake_occlusion
from meshy_rider.garment_uv import PACK_MARGIN
from meshy_rider.palette import linear_to_srgb

SIZE = 32
RED = (0.8, 0.1, 0.1, 1.0)


def plane(name, z=0.0, size=0.5, segments=1):
    bm = bmesh.new()
    bm.loops.layers.uv.new('UVMap')
    bmesh.ops.create_grid(bm, x_segments=segments, y_segments=segments, size=size, matrix=Matrix.Translation((0, 0, z)), calc_uvs=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def coloured(obj, colour):
    material = bpy.data.materials.new(obj.name)
    material.use_nodes = True
    material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = colour
    obj.data.materials.append(material)
    return obj


def pixels(image):
    return np.array(image.pixels[:], np.float32).reshape(image.size[1], image.size[0], 4)


class BakeFrom(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_copies_the_source_colour_onto_the_garment(self):
        source = coloured(plane('source', z=0.002), RED)
        garment = plane('garment')
        image = bake_from(source, garment, 'DIFFUSE', SIZE, reach=0.01)
        centre = pixels(image)[SIZE // 2, SIZE // 2]
        expected = linear_to_srgb(np.array(RED[:3], np.float32))
        for channel in range(3):
            self.assertAlmostEqual(float(centre[channel]), float(expected[channel]), places=1)

    def test_a_flat_source_bakes_a_flat_normal(self):
        source = plane('source', z=0.002)
        garment = plane('garment')
        image = bake_from(source, garment, 'NORMAL', SIZE, reach=0.01)
        self.assertGreater(float(pixels(image)[SIZE // 2, SIZE // 2, 2]), 0.95)

    def test_the_garment_keeps_no_extra_material_nodes(self):
        source = plane('source', z=0.002)
        garment = coloured(plane('garment'), RED)
        before = len(garment.data.materials[0].node_tree.nodes)
        bake_from(source, garment, 'ROUGHNESS', SIZE, reach=0.01)
        self.assertEqual(len(garment.data.materials[0].node_tree.nodes), before)


class BakeMargin(unittest.TestCase):
    def test_the_margin_fills_half_the_gap_between_packed_islands(self):
        for size in (512, 1024, 2048):
            self.assertGreaterEqual(2 * bake_margin(size), PACK_MARGIN * size)

    def test_the_gap_keeps_islands_apart_through_three_mip_levels(self):
        self.assertGreaterEqual(PACK_MARGIN * 2048, 2 ** 3)


class BakeOcclusion(unittest.TestCase):
    def test_a_covered_garment_is_darker_than_an_open_one(self):
        reset_scene()
        garment = plane('garment', segments=4)
        roof = plane('roof', z=0.02, size=0.3)
        image = bake_occlusion(garment, [roof], SIZE, samples=16)
        values = pixels(image)[..., 0]
        self.assertLess(float(values[SIZE // 2, SIZE // 2]), float(values[1, 1]) - 0.2)

    def test_only_the_named_occluders_shade_it(self):
        reset_scene()
        garment = plane('garment', segments=4)
        shell = plane('shell', z=0.001, size=0.6)
        image = bake_occlusion(garment, [], SIZE, samples=16)
        values = pixels(image)[..., 0]
        self.assertGreater(float(values[SIZE // 2, SIZE // 2]), 0.9)
        self.assertFalse(shell.hide_render)


if __name__ == '__main__':
    unittest.main()
