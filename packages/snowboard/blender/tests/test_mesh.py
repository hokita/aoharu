import unittest

import bmesh
import bpy

from meshy_rider.mesh import SHARP_LIMIT, SOFT_LIMIT, TEXTURE_LIMIT, decimate, shrink_textures, triangle_count
from common.scene import reset_scene


def dense_sphere():
    reset_scene()
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=128, v_segments=96, radius=1.0)
    mesh = bpy.data.meshes.new('body')
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new('body', mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


class DecimateTest(unittest.TestCase):
    def test_brings_the_mesh_to_the_target(self):
        body = dense_sphere()
        decimate(body, 5000)
        self.assertLessEqual(triangle_count(body), 5000)
        self.assertGreater(triangle_count(body), 4000)

    def test_leaves_a_small_mesh_alone(self):
        body = dense_sphere()
        before = triangle_count(body)
        decimate(body, before + 1)
        self.assertEqual(triangle_count(body), before)


class ShrinkTexturesTest(unittest.TestCase):
    def test_caps_the_longest_side_and_keeps_the_aspect(self):
        reset_scene()
        image = bpy.data.images.new('base', 4096, 2048)
        shrink_textures()
        self.assertEqual(tuple(image.size), (TEXTURE_LIMIT, TEXTURE_LIMIT // 2))

    def test_lets_the_sharp_texture_keep_more_detail_than_the_rest(self):
        reset_scene()
        base = bpy.data.images.new('base', 4096, 4096)
        normal = bpy.data.images.new('normal', 4096, 4096)
        shrink_textures(sharp=base)
        self.assertEqual(tuple(base.size), (SHARP_LIMIT, SHARP_LIMIT))
        self.assertEqual(tuple(normal.size), (TEXTURE_LIMIT, TEXTURE_LIMIT))

    def test_gives_the_soft_texture_less_detail_than_the_rest(self):
        reset_scene()
        roughness = bpy.data.images.new('roughness', 4096, 4096)
        normal = bpy.data.images.new('normal', 4096, 4096)
        shrink_textures(soft=roughness)
        self.assertEqual(tuple(roughness.size), (SOFT_LIMIT, SOFT_LIMIT))
        self.assertLess(SOFT_LIMIT, TEXTURE_LIMIT)
        self.assertEqual(tuple(normal.size), (TEXTURE_LIMIT, TEXTURE_LIMIT))
