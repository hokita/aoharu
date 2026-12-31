import math
import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.stretch import Joint, area_shares, joint_shares, parse_baseline, principal_stretches, regressions

TRIANGLE = np.array([[[0.0, 0.0, 0.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0]]])


class PrincipalStretches(unittest.TestCase):
    def test_an_unchanged_triangle_neither_stretches_nor_squashes(self):
        np.testing.assert_allclose(principal_stretches(TRIANGLE, TRIANGLE), [[1.0, 1.0]])

    def test_a_rotated_triangle_keeps_its_shape(self):
        turned = TRIANGLE @ np.array(Matrix.Rotation(1.1, 3, 'Z')).T
        np.testing.assert_allclose(principal_stretches(TRIANGLE, turned), [[1.0, 1.0]], atol=1e-9)

    def test_doubling_one_side_stretches_two_times_along_it(self):
        np.testing.assert_allclose(principal_stretches(TRIANGLE, TRIANGLE * [2.0, 1.0, 1.0]), [[2.0, 1.0]])

    def test_halving_one_side_squashes_it(self):
        np.testing.assert_allclose(principal_stretches(TRIANGLE, TRIANGLE * [1.0, 0.5, 1.0]), [[1.0, 0.5]])


class AreaShares(unittest.TestCase):
    def test_shares_are_weighted_by_rest_area(self):
        small = TRIANGLE * 0.5
        rest = np.concatenate([TRIANGLE, small])
        posed = np.concatenate([TRIANGLE * [2.0, 1.0, 1.0], small])
        stretched, squashed = area_shares(rest, posed)
        self.assertAlmostEqual(stretched, 80.0)
        self.assertAlmostEqual(squashed, 0.0)

    def test_a_squashed_triangle_counts_as_squashed(self):
        stretched, squashed = area_shares(TRIANGLE, TRIANGLE * [1.0, 0.5, 1.0])
        self.assertEqual((stretched, squashed), (0.0, 100.0))


class Regressions(unittest.TestCase):
    SHIPPED = {'hip.L': {'stretched': 12.9, 'squashed': 7.5}, 'knee.L': {'stretched': 2.1, 'squashed': 5.7}}
    BASELINE = {'shipped': SHIPPED, 'accepted': []}

    def test_names_each_share_worse_than_the_baseline_past_the_tolerance(self):
        current = {'hip.L': {'stretched': 13.6, 'squashed': 6.9}, 'knee.L': {'stretched': 1.9, 'squashed': 5.9}}
        self.assertEqual(regressions(current, self.BASELINE, tolerance=0.1), ['hip.L stretched 13.6% of the area, the shipped rider 12.9% (allowed +0.1 points)', 'knee.L squashed 5.9% of the area, the shipped rider 5.7% (allowed +0.1 points)'])

    def test_within_the_tolerance_is_no_regression(self):
        current = {'hip.L': {'stretched': 13.6, 'squashed': 6.9}, 'knee.L': {'stretched': 1.9, 'squashed': 5.9}}
        self.assertEqual(regressions(current, self.BASELINE, tolerance=1.0), [])

    def test_a_joint_the_baseline_lacks_is_a_regression(self):
        self.assertEqual(regressions({'neck': {'stretched': 0.0, 'squashed': 0.0}}, {'shipped': {}, 'accepted': []}, tolerance=0.0), ['neck has no baseline'])

    def test_an_accepted_share_up_to_its_value_is_no_regression(self):
        baseline = {'shipped': self.SHIPPED, 'accepted': [{'joint': 'hip.L', 'share': 'stretched', 'value': 13.6, 'reason': 'hidden'}]}
        current = {'hip.L': {'stretched': 13.6, 'squashed': 6.9}, 'knee.L': {'stretched': 1.9, 'squashed': 5.7}}
        self.assertEqual(regressions(current, baseline, tolerance=0.0), [])

    def test_an_accepted_share_past_its_value_names_the_reason(self):
        baseline = {'shipped': self.SHIPPED, 'accepted': [{'joint': 'hip.L', 'share': 'stretched', 'value': 13.6, 'reason': 'hidden'}]}
        current = {'hip.L': {'stretched': 14.0, 'squashed': 6.9}, 'knee.L': {'stretched': 1.9, 'squashed': 5.7}}
        self.assertEqual(regressions(current, baseline, tolerance=0.0), ['hip.L stretched 14.0% of the area, the accepted 13.6% (allowed +0.0 points); accepted because hidden'])


class ParseBaseline(unittest.TestCase):
    SHARES = {'stretched': 1.0, 'squashed': 2.0}

    def test_reads_shipped_shares_and_accepted_entries(self):
        value = {'shipped': {'neck': self.SHARES}, 'accepted': [{'joint': 'neck', 'share': 'stretched', 'value': 1.5, 'reason': 'hidden'}]}
        self.assertEqual(parse_baseline(value), value)

    def test_an_accepted_entry_without_a_reason_is_refused(self):
        with self.assertRaises(ValueError):
            parse_baseline({'shipped': {'neck': self.SHARES}, 'accepted': [{'joint': 'neck', 'share': 'stretched', 'value': 1.5, 'reason': ''}]})

    def test_an_accepted_entry_for_a_joint_not_in_the_shipped_shares_is_refused(self):
        with self.assertRaises(ValueError):
            parse_baseline({'shipped': {'neck': self.SHARES}, 'accepted': [{'joint': 'elbow.R', 'share': 'squashed', 'value': 9.0, 'reason': 'hidden'}]})

    def test_an_accepted_entry_for_an_unknown_share_is_refused(self):
        with self.assertRaises(ValueError):
            parse_baseline({'shipped': {'neck': self.SHARES}, 'accepted': [{'joint': 'neck', 'share': 'twisted', 'value': 1.5, 'reason': 'hidden'}]})

    def test_a_plain_map_of_shares_is_refused(self):
        with self.assertRaises(ValueError):
            parse_baseline({'neck': self.SHARES})


BONES = {
    'mixamorig:Hips': (None, (0, 0, 0.0), (0, 0, 0.5)),
    'mixamorig:LeftUpLeg': ('mixamorig:Hips', (0, 0, 0.5), (0, 0, 1.0)),
}
BEND = math.radians(90)


def bending_rig():
    data = bpy.data.armatures.new('Armature')
    rig = bpy.data.objects.new('Armature', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, head, tail) in BONES.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def rigid_tube(rig):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=12, radius1=0.05, radius2=0.05, depth=1.0, matrix=Matrix.Translation((0, 0, 0.5)))
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.5], cuts=9)
    mesh = bpy.data.meshes.new('tube')
    bm.to_mesh(mesh)
    bm.free()
    tube = bpy.data.objects.new('tube', mesh)
    bpy.context.scene.collection.objects.link(tube)
    lower = tube.vertex_groups.new(name='mixamorig:Hips')
    upper = tube.vertex_groups.new(name='mixamorig:LeftUpLeg')
    for vert in mesh.vertices:
        (upper if vert.co.z > 0.5 else lower).add([vert.index], 1.0, 'REPLACE')
    tube.parent = rig
    tube.modifiers.new('Armature', 'ARMATURE').object = rig
    return tube


def keyed_clip(rig, name, angle):
    rig.animation_data_create()
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    bone = rig.pose.bones['mixamorig:LeftUpLeg']
    bone.rotation_mode = 'XYZ'
    for frame in (1, 3):
        bone.rotation_euler = (angle, 0, 0)
        bone.keyframe_insert('rotation_euler', frame=frame)
    return action


class JointShares(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = bending_rig()
        self.tube = rigid_tube(self.rig)
        self.joints = {'hip.L': Joint('LeftUpLeg', 0.15)}

    def test_a_straight_clip_stretches_nothing(self):
        keyed_clip(self.rig, 'stance', 0.0)
        shares = joint_shares(self.rig, [self.tube], self.joints, ['stance@mid'])
        self.assertEqual(shares['hip.L'], {'stretched': 0.0, 'squashed': 0.0})

    def test_a_hard_bend_at_a_rigid_split_stretches_the_outside_of_the_joint(self):
        keyed_clip(self.rig, 'stance', BEND)
        shares = joint_shares(self.rig, [self.tube], self.joints, ['stance@mid'])
        self.assertGreater(shares['hip.L']['stretched'], 0.0)
        self.assertLess(shares['hip.L']['stretched'], 100.0)

    def test_shares_are_the_mean_over_the_poses(self):
        keyed_clip(self.rig, 'stance', BEND)
        bent = joint_shares(self.rig, [self.tube], self.joints, ['stance@mid'])['hip.L']['stretched']
        keyed_clip(self.rig, 'jump', 0.0)
        both = joint_shares(self.rig, [self.tube], self.joints, ['stance@mid', 'jump@mid'])['hip.L']['stretched']
        self.assertAlmostEqual(both, bent / 2)


if __name__ == '__main__':
    unittest.main()
