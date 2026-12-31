import unittest

import bmesh
import bpy
from mathutils import Matrix, Vector

from common.scene import reset_scene
from meshy_rider.part_skin import CUFF_FADE, follow_boots, kept_sleeve_share, match_seams, skin_parts, sleeve_share

ARM = [(Vector((0.17, 0, 1.3)), Vector((0.45, 0, 1.3)))]
CORE = [(Vector((0, 0, 1.0)), Vector((0, 0, 1.4)))]
BLEND = 0.06
REACH = 0.03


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

    def test_tip_bones_and_markers_move_nothing(self):
        for part in self.parts.values():
            names = {g.name for g in part.vertex_groups if any(g.index == e.group and e.weight > 0 for v in part.data.vertices for e in v.groups)}
            self.assertNotIn('mixamorig:HeadTop_End', names)
            self.assertNotIn('headfront', names)


if __name__ == '__main__':
    unittest.main()
