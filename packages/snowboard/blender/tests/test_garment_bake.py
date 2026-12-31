import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.garment_bake import OCCLUSION_REACH, bake_from, bake_margin, bake_occlusion, free_space
from meshy_rider.garment_uv import PACK_MARGIN
from meshy_rider.palette import linear_to_srgb

SIZE = 32
RED = (0.8, 0.1, 0.1, 1.0)
BLUE = (0.1, 0.2, 0.8, 1.0)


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


def facing_down(obj):
    material = bpy.data.materials.new(f'{obj.name}_worn')
    material.use_nodes = True
    nodes = material.node_tree.nodes
    tilt = nodes.new('ShaderNodeNormalMap')
    tilt.inputs['Color'].default_value = (0.5, 0.5, 0.0, 1.0)
    material.node_tree.links.new(tilt.outputs['Normal'], nodes['Principled BSDF'].inputs['Normal'])
    obj.data.materials.append(material)
    return obj


def torso_under_sleeve(gap, torso_z=0.0):
    bm = bmesh.new()
    bm.loops.layers.uv.new('UVMap')
    torso = bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5, matrix=Matrix.Translation((0, 0, torso_z)), calc_uvs=True)
    sleeve = bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5, matrix=Matrix.Translation((0, 0, torso_z + gap)), calc_uvs=True)
    sleeve_faces = list({face for vert in sleeve['verts'] for face in vert.link_faces})
    bmesh.ops.reverse_faces(bm, faces=sleeve_faces)
    for face in sleeve_faces:
        face.material_index = 1
    mesh = bpy.data.meshes.new('source')
    bm.to_mesh(mesh)
    bm.free()
    source = bpy.data.objects.new('source', mesh)
    bpy.context.scene.collection.objects.link(source)
    for name, colour in (('torso', BLUE), ('sleeve', RED)):
        material = bpy.data.materials.new(name)
        material.use_nodes = True
        material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = colour
        mesh.materials.append(material)
    return source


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


    def test_a_sleeve_lying_closer_than_the_reach_does_not_paint_the_torso_under_it(self):
        source = torso_under_sleeve(gap=0.004)
        garment = plane('garment')
        image = bake_from(source, garment, 'DIFFUSE', SIZE, reach=0.01)
        centre = pixels(image)[SIZE // 2, SIZE // 2]
        self.assertGreater(float(centre[2]), float(centre[0]))

    def test_a_garment_just_inside_its_source_still_bakes_the_source(self):
        source = torso_under_sleeve(gap=0.006, torso_z=0.002)
        garment = plane('garment')
        image = bake_from(source, garment, 'DIFFUSE', SIZE, reach=0.01)
        centre = pixels(image)[SIZE // 2, SIZE // 2]
        self.assertGreater(float(centre[2]), float(centre[0]))


class FreeSpace(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_measures_up_to_the_first_surface_facing_back(self):
        source = torso_under_sleeve(gap=0.004)
        garment = plane('garment')
        self.assertTrue(np.allclose(free_space(garment, source, reach=0.01), 0.004, atol=1e-5))

    def test_looks_through_its_own_source_seen_from_behind(self):
        source = torso_under_sleeve(gap=0.006, torso_z=0.002)
        garment = plane('garment')
        self.assertTrue(np.allclose(free_space(garment, source, reach=0.01), 0.008, atol=1e-5))

    def test_open_space_stops_at_the_reach(self):
        source = plane('source', z=0.002)
        garment = plane('garment')
        self.assertTrue(np.allclose(free_space(garment, source, reach=0.01), 0.01))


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

    def test_rays_leave_the_surface_by_its_shape_not_by_a_normal_map_it_still_wears(self):
        reset_scene()
        garment = facing_down(plane('garment', segments=4))
        floor = plane('floor', z=-0.02, size=0.8)
        material = garment.data.materials[0]
        image = bake_occlusion(garment, [floor], SIZE, samples=16)
        self.assertGreater(float(pixels(image)[SIZE // 2, SIZE // 2, 0]), 0.9)
        self.assertIs(garment.data.materials[0], material)

    def test_a_cover_farther_off_than_a_fold_leaves_it_open(self):
        reset_scene()
        garment = plane('garment', segments=4)
        hood = plane('hood', z=OCCLUSION_REACH * 3, size=0.3)
        image = bake_occlusion(garment, [hood], SIZE, samples=16)
        self.assertGreater(float(pixels(image)[SIZE // 2, SIZE // 2, 0]), 0.9)

    def test_a_scene_without_a_world_keeps_none(self):
        reset_scene()
        bpy.context.scene.world = None
        bake_occlusion(plane('garment', segments=4), [], SIZE, samples=4)
        self.assertIsNone(bpy.context.scene.world)

    def test_the_scene_world_keeps_its_own_reach(self):
        reset_scene()
        world = bpy.data.worlds.new('sky')
        world.light_settings.distance = 10.0
        bpy.context.scene.world = world
        bake_occlusion(plane('garment', segments=4), [], SIZE, samples=4)
        self.assertIs(bpy.context.scene.world, world)
        self.assertEqual(world.light_settings.distance, 10.0)

    def test_only_the_named_occluders_shade_it(self):
        reset_scene()
        garment = plane('garment', segments=4)
        shell = plane('shell', z=0.001, size=0.6)
        image = bake_occlusion(garment, [], SIZE, samples=16)
        values = pixels(image)[..., 0]
        self.assertGreater(float(values[SIZE // 2, SIZE // 2]), 0.9)
        self.assertFalse(shell.hide_render)

    def test_a_longer_reach_lets_a_farther_cover_shade_it(self):
        reset_scene()
        garment = plane('garment', segments=4)
        cover = plane('cover', z=OCCLUSION_REACH * 3, size=0.6)
        image = bake_occlusion(garment, [cover], SIZE, samples=16, reach=OCCLUSION_REACH * 10)
        self.assertLess(float(pixels(image)[SIZE // 2, SIZE // 2, 0]), 0.8)


if __name__ == '__main__':
    unittest.main()
