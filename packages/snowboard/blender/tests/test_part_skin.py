import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

from common.scene import reset_scene
from meshy_rider.head_neck import mark_neck
from meshy_rider.part_skin import CUFF_FADE, MIN_WEIGHT, follow_boots, follow_layer_beneath, kept_sleeve_share, match_seams, skin_parts, sleeve_share, surface_weights

ARM = [(Vector((0.17, 0, 1.3)), Vector((0.45, 0, 1.3)))]
CORE = [(Vector((0, 0, 1.0)), Vector((0, 0, 1.4)))]
BLEND = 0.06
REACH = 0.03
SKIN = (1.0, 0.71, 0.62)
HAIR = (0.12, 0.12, 0.14)
HEAD_JOINT = 1.38


def strip(name, low, high, weights):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=10, y_segments=10, size=0.05, matrix=Matrix.Identity(4))
    for vert in bm.verts:
        vert.co.z = vert.co.y
        vert.co.y = 0
        vert.co.z = low + (vert.co.z + 0.05) / 0.1 * (high - low)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for bone, weight in weights.items():
        obj.vertex_groups.new(name=bone).add(range(len(mesh.vertices)), weight, 'REPLACE')
    return obj


def weights_of(obj, index):
    names = {g.index: g.name for g in obj.vertex_groups}
    return {names[g.group]: round(g.weight, 4) for g in obj.data.vertices[index].groups if g.weight > 1e-4}


class SleeveShare(unittest.TestCase):
    def test_full_near_the_arm_none_near_the_spine_half_between(self):
        self.assertAlmostEqual(sleeve_share(Vector((0.4, 0, 1.3)), ARM, CORE, BLEND), 1.0)
        self.assertAlmostEqual(sleeve_share(Vector((0.02, 0, 1.2)), ARM, CORE, BLEND), 0.0)
        middle = Vector((0.085, 0, 1.3 + 0.0))
        self.assertAlmostEqual(sleeve_share(middle, ARM, CORE, BLEND), 0.5, places=2)


class KeptSleeveShare(unittest.TestCase):
    def test_inside_the_band_the_torso_band_wins(self):
        self.assertAlmostEqual(kept_sleeve_share(1.0, block=1.0), 0.0)

    def test_part_way_into_the_band_the_sleeve_keeps_the_rest(self):
        self.assertAlmostEqual(kept_sleeve_share(1.0, block=0.25), 0.75)

    def test_outside_the_band_the_sleeve_share_is_unchanged(self):
        self.assertAlmostEqual(kept_sleeve_share(0.4, block=0.0), 0.4)


class MatchSeams(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_inner_edge_takes_the_outer_weights_and_fades_back_beyond_the_reach(self):
        outer = strip('jacket', 1.0, 1.1, {'Spine': 1.0})
        inner = strip('pants', 0.9, 1.0, {'Hips': 1.0})
        match_seams(inner, [outer], REACH)
        top = max(range(len(inner.data.vertices)), key=lambda i: inner.data.vertices[i].co.z)
        bottom = min(range(len(inner.data.vertices)), key=lambda i: inner.data.vertices[i].co.z)
        self.assertEqual(weights_of(inner, top), {'Spine': 1.0})
        self.assertEqual(weights_of(inner, bottom), {'Hips': 1.0})

    def test_vertices_left_out_keep_their_own_weights_at_the_seam(self):
        outer = strip('jacket', 1.0, 1.1, {'Spine': 1.0})
        inner = strip('head', 0.9, 1.0, {'Head': 1.0})
        left = {v.index for v in inner.data.vertices if v.co.x > 0}
        match_seams(inner, [outer], REACH, set(range(len(inner.data.vertices))) - left)
        tops = [v.index for v in inner.data.vertices if v.co.z > 0.999]
        self.assertTrue(all(weights_of(inner, i) == {'Head': 1.0} for i in tops if i in left))
        self.assertTrue(all(weights_of(inner, i) == {'Spine': 1.0} for i in tops if i not in left))

    def test_weights_stay_normalised(self):
        outer = strip('jacket', 1.0, 1.1, {'Spine': 1.0})
        inner = strip('pants', 0.9, 1.0, {'Hips': 1.0})
        match_seams(inner, [outer], REACH)
        for vert in inner.data.vertices:
            self.assertAlmostEqual(sum(g.weight for g in vert.groups), 1.0, places=4)


RIG = {
    'mixamorig:Hips': (None, (0, 0, 0.9), (0, 0, 1.0)),
    'mixamorig:Spine': ('mixamorig:Hips', (0, 0, 1.0), (0, 0, 1.15)),
    'mixamorig:Spine1': ('mixamorig:Spine', (0, 0, 1.15), (0, 0, 1.3)),
    'mixamorig:Neck': ('mixamorig:Spine1', (0, 0, 1.3), (0, 0, 1.38)),
    'mixamorig:Head': ('mixamorig:Neck', (0, 0, 1.38), (0, 0, 1.5)),
    'mixamorig:HeadTop_End': ('mixamorig:Head', (0, 0, 1.5), (0, 0, 1.55)),
    'mixamorig:LeftArm': ('mixamorig:Spine1', (0.17, 0, 1.3), (0.45, 0, 1.3)),
    'mixamorig:LeftForeArm': ('mixamorig:LeftArm', (0.45, 0, 1.3), (0.7, 0, 1.3)),
    'mixamorig:LeftUpLeg': ('mixamorig:Hips', (0.1, 0, 0.9), (0.1, 0, 0.5)),
    'mixamorig:LeftLeg': ('mixamorig:LeftUpLeg', (0.1, 0, 0.5), (0.1, 0, 0.1)),
    'mixamorig:LeftFoot': ('mixamorig:LeftLeg', (0.1, 0, 0.1), (0.1, -0.1, 0.02)),
    'mixamorig:LeftToeBase': ('mixamorig:LeftFoot', (0.1, -0.1, 0.02), (0.1, -0.18, 0.02)),
    'headfront': ('mixamorig:Head', (0, -0.1, 1.45), (0, -0.15, 1.45)),
}


def rig():
    data = bpy.data.armatures.new('Armature')
    obj = bpy.data.objects.new('Armature', data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, head, tail) in RIG.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj


def tube(name, centre, radius, low, high, axis='Z'):
    bm = bmesh.new()
    depth = high - low
    rotate = Matrix.Rotation(1.5708, 4, 'Y') if axis == 'X' else Matrix.Identity(4)
    place = Matrix.Translation(centre) @ rotate @ Matrix.Translation((0, 0, low + depth / 2))
    bmesh.ops.create_cone(bm, cap_ends=False, segments=16, radius1=radius, radius2=radius, depth=depth, matrix=place)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > depth / 2], cuts=7)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def leg_strip(name, low, high, weights):
    obj = strip(name, low, high, weights)
    obj.location.x = 0.1
    bpy.context.view_layer.update()
    obj.data.transform(obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)
    return obj


def lowest_at_or_above(obj, height):
    return min((v for v in obj.data.vertices if v.co.z >= height - 1e-6), key=lambda v: v.co.z).index


class FollowBoots(unittest.TestCase):
    BOOT_TOP = 0.2

    def setUp(self):
        reset_scene()
        self.rig = rig()
        self.boots = leg_strip('boots', 0.02, self.BOOT_TOP, {'mixamorig:LeftFoot': 1.0})
        self.pants = leg_strip('pants', 0.12, 0.5, {'mixamorig:LeftLeg': 1.0})
        follow_boots(self.rig, self.pants, self.boots)

    def test_the_cuff_over_the_boot_moves_with_the_boot(self):
        cuff = lowest_at_or_above(self.pants, 0.12)
        self.assertEqual(weights_of(self.pants, cuff), {'mixamorig:LeftFoot': 1.0})

    def test_the_leg_above_the_boot_keeps_its_own_weights(self):
        leg = lowest_at_or_above(self.pants, self.BOOT_TOP + CUFF_FADE)
        self.assertEqual(weights_of(self.pants, leg), {'mixamorig:LeftLeg': 1.0})

    def test_the_cuff_hands_over_to_the_leg_just_above_the_boot_top(self):
        between = lowest_at_or_above(self.pants, self.BOOT_TOP + CUFF_FADE * 0.3)
        weights = weights_of(self.pants, between)
        self.assertGreater(weights['mixamorig:LeftFoot'], 0.0)
        self.assertGreater(weights['mixamorig:LeftLeg'], 0.0)

    def test_the_boots_keep_their_weights(self):
        for vert in self.boots.data.vertices:
            self.assertEqual(weights_of(self.boots, vert.index), {'mixamorig:LeftFoot': 1.0})


def painted(obj, colour):
    obj.data.uv_layers.new(name='UVMap')
    image = bpy.data.images.new(obj.name, 4, 4)
    pixels = np.ones((4, 4, 4), np.float32)
    pixels[..., :3] = colour
    image.pixels.foreach_set(pixels.ravel())
    material = bpy.data.materials.new(obj.name)
    material.use_nodes = True
    texture = material.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    material.node_tree.links.new(texture.outputs['Color'], material.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    obj.data.materials.append(material)
    return obj


def assert_weights_close(case, found, wanted):
    for name in found.keys() | wanted.keys():
        case.assertAlmostEqual(found.get(name, 0.0), wanted.get(name, 0.0), delta=2 * MIN_WEIGHT, msg=name)


def layer(name, low, high, depth, weights):
    obj = strip(name, low, high, weights)
    obj.data.transform(Matrix.Translation((0, depth, 0)))
    return obj


def nearest_to(obj, height):
    return min(obj.data.vertices, key=lambda v: (abs(v.co.z - height), abs(v.co.x))).index


class SurfaceWeights(unittest.TestCase):
    def test_a_point_between_two_vertices_blends_their_weights(self):
        reset_scene()
        source = layer('source', 0.0, 1.0, 0.0, {})
        lower = source.vertex_groups.new(name='mixamorig:Hips')
        upper = source.vertex_groups.new(name='mixamorig:Spine')
        for vert in source.data.vertices:
            (upper if vert.co.z > 0.5 else lower).add([vert.index], 1.0, 'REPLACE')
        rows = sorted({round(v.co.z, 6) for v in source.data.vertices})
        below, above = max(z for z in rows if z <= 0.5), min(z for z in rows if z > 0.5)
        weights = surface_weights(source)(Vector((0.0, 0.01, (below + above) / 2)))
        self.assertAlmostEqual(weights['mixamorig:Hips'], 0.5, places=4)
        self.assertAlmostEqual(weights['mixamorig:Spine'], 0.5, places=4)


class FollowLayerBeneath(unittest.TestCase):
    BAND = 0.1
    RIM = 0.85
    BODY = {'mixamorig:Spine': 1.0}
    PANTS = {'mixamorig:LeftUpLeg': 1.0}
    JACKET = {'mixamorig:Hips': 1.0}

    def setUp(self):
        reset_scene()
        self.body = layer('body', 0.4, 1.4, 0.02, self.BODY)
        self.pants = layer('pants', 0.5, 0.95, 0.0, self.PANTS)
        self.jacket = layer('jacket', self.RIM, 1.3, -0.01, self.JACKET)

    def follow(self):
        follow_layer_beneath(self.jacket, self.pants, self.body, self.BAND)

    def test_the_inner_layer_under_the_rim_takes_the_body_weights(self):
        self.follow()
        self.assertGreater(weights_of(self.pants, nearest_to(self.pants, self.RIM)).get('mixamorig:Spine', 0.0), 0.9)

    def test_the_rim_takes_the_weights_of_the_layer_beneath(self):
        self.follow()
        rim = nearest_to(self.jacket, self.RIM)
        assert_weights_close(self, weights_of(self.jacket, rim), surface_weights(self.pants)(self.jacket.data.vertices[rim].co))

    def test_both_layers_keep_their_own_weights_beyond_the_band(self):
        self.follow()
        self.assertEqual(weights_of(self.pants, nearest_to(self.pants, 0.5)), self.PANTS)
        self.assertEqual(weights_of(self.jacket, nearest_to(self.jacket, 1.3)), self.JACKET)

    def test_the_inner_layer_hands_over_inside_the_band(self):
        self.follow()
        weights = weights_of(self.pants, nearest_to(self.pants, self.RIM - self.BAND / 2))
        self.assertGreater(weights['mixamorig:Spine'], 0.0)
        self.assertGreater(weights['mixamorig:LeftUpLeg'], 0.0)

    def test_an_outer_layer_off_the_inner_one_changes_nothing(self):
        self.jacket.data.transform(Matrix.Translation((0, -0.1, 0)))
        self.follow()
        self.assertEqual({tuple(weights_of(self.pants, v.index).items()) for v in self.pants.data.vertices}, {tuple(self.PANTS.items())})
        self.assertEqual({tuple(weights_of(self.jacket, v.index).items()) for v in self.jacket.data.vertices}, {tuple(self.JACKET.items())})


class SkinParts(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = rig()
        self.parts = {
            'jacket': tube('jacket', (0, 0, 0), 0.15, 0.95, 1.3),
            'pants': tube('pants', (0.1, 0, 0), 0.15, 0.5, 0.95),
        }
        skin_parts(self.rig, self.parts)

    def test_every_vertex_has_up_to_four_normalised_influences(self):
        for part in self.parts.values():
            for vert in part.data.vertices:
                self.assertGreaterEqual(len(vert.groups), 1)
                self.assertLessEqual(len(vert.groups), 4)
                self.assertAlmostEqual(sum(g.weight for g in vert.groups), 1.0, places=4)

    def test_every_part_follows_the_rig(self):
        for part in self.parts.values():
            self.assertIs(part.find_armature(), self.rig)

    def test_the_boots_take_nothing_from_the_pants_over_them(self):
        reset_scene()
        self.rig = rig()
        alone = tube('boots', (0.1, 0, 0), 0.06, 0.02, 0.2)
        skin_parts(self.rig, {'boots': alone})
        own = [weights_of(alone, v.index) for v in alone.data.vertices]
        reset_scene()
        self.rig = rig()
        boots = tube('boots', (0.1, 0, 0), 0.06, 0.02, 0.2)
        pants = tube('pants', (0.1, 0, 0), 0.07, 0.12, 0.5)
        skin_parts(self.rig, {'pants': pants, 'boots': boots})
        self.assertEqual([weights_of(boots, v.index) for v in boots.data.vertices], own)

    def test_with_a_body_the_jacket_hem_moves_with_the_pants_beneath(self):
        reset_scene()
        self.rig = rig()
        body = tube('body', (0, 0, 0), 0.13, 0.4, 1.4)
        body.vertex_groups.new(name='mixamorig:Hips').add(range(len(body.data.vertices)), 1.0, 'REPLACE')
        jacket = tube('jacket', (0, 0, 0), 0.16, 0.85, 1.3)
        pants = tube('pants', (0, 0, 0), 0.15, 0.5, 0.95)
        skin_parts(self.rig, {'jacket': jacket, 'pants': pants}, body=body)
        hem = min(jacket.data.vertices, key=lambda v: v.co.z)
        assert_weights_close(self, weights_of(jacket, hem.index), surface_weights(pants)(jacket.matrix_world @ hem.co))

    def test_the_head_above_its_joint_takes_nothing_from_a_hood_around_it(self):
        reset_scene()
        self.rig = rig()
        alone = painted(tube('head', (0, 0, 0), 0.1, 1.3, 1.45), SKIN)
        skin_parts(self.rig, {'head': alone})
        own = [weights_of(alone, v.index) for v in alone.data.vertices]
        reset_scene()
        self.rig = rig()
        head = painted(tube('head', (0, 0, 0), 0.1, 1.3, 1.45), SKIN)
        hood = tube('jacket', (0, 0, 0), 0.11, 1.0, 1.46)
        skin_parts(self.rig, {'head': head, 'jacket': hood})
        above = [v.index for v in head.data.vertices if v.co.z > HEAD_JOINT]
        self.assertEqual([weights_of(head, i) for i in above], [own[i] for i in above])

    def test_a_marked_neck_blends_into_the_neck_while_unmarked_hair_stays_on_the_head(self):
        reset_scene()
        self.rig = rig()
        head = painted(tube('head', (0, 0, 0), 0.1, 1.3, 1.45), HAIR)
        mark_neck(head, {p.index for p in head.data.polygons if p.center.z < 1.33})
        skin_parts(self.rig, {'head': head})
        lowest = min(head.data.vertices, key=lambda v: v.co.z)
        unmarked_low = min((v for v in head.data.vertices if v.co.z > 1.34), key=lambda v: v.co.z)
        self.assertIn('mixamorig:Neck', weights_of(head, lowest.index))
        self.assertEqual(weights_of(head, unmarked_low.index), {'mixamorig:Head': 1.0})

    def test_tip_bones_and_markers_move_nothing(self):
        for part in self.parts.values():
            names = {g.name for g in part.vertex_groups if any(g.index == e.group and e.weight > 0 for v in part.data.vertices for e in v.groups)}
            self.assertNotIn('mixamorig:HeadTop_End', names)
            self.assertNotIn('headfront', names)


if __name__ == '__main__':
    unittest.main()
