import math
import unittest

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

from common.scene import reset_scene
from meshy_rider.clips import add_clip
from meshy_rider.neck_fit import HEAD_SHARE, anatomical_heads, depth_span, fit_neck, keep_deformation

CHAIN = {
    'mixamorig:Hips': (None, (0, 0.1, 1.0), (0, 0.1, 1.1)),
    'mixamorig:Spine': ('mixamorig:Hips', (0, 0.1, 1.1), (0, 0.1, 1.2)),
    'mixamorig:Spine1': ('mixamorig:Spine', (0, 0.1, 1.2), (0, 0.1, 1.3)),
    'mixamorig:Spine2': ('mixamorig:Spine1', (0, 0.1, 1.3), (0, 0.1, 1.4)),
    'mixamorig:Neck': ('mixamorig:Spine2', (0, 0.1, 1.4), (0, 0.1, 1.5)),
    'mixamorig:Head': ('mixamorig:Neck', (0, 0.1, 1.5), (0, 0.1, 1.7)),
    'headfront': ('mixamorig:Head', (0, 0.0, 1.6), (0, -0.1, 1.6)),
    'mixamorig:LeftShoulder': ('mixamorig:Spine2', (0.05, 0.05, 1.38), (0.15, 0.05, 1.38)),
}


def chain_rig(chain=CHAIN):
    data = bpy.data.armatures.new('Armature')
    obj = bpy.data.objects.new('Armature', data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, head, tail) in chain.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[parent]
            bone.use_connect = tuple(data.edit_bones[parent].tail) == tuple(bone.head)
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj


def box(back, front, low, high, width=0.2, step=0.005):
    ys = np.arange(-front, -back + step / 2, step)
    zs = np.arange(low, high + step / 2, step)
    xs = np.arange(-width / 2, width / 2 + step / 2, step)
    shell = [(x, y, z) for x in xs for z in zs for y in (ys[0], ys[-1])]
    return np.array(shell)


def deformations(rig):
    found = {}
    for bone in rig.pose.bones:
        rest = bone.bone.matrix_local.to_3x3()
        found[bone.name] = (bone.matrix.to_3x3() @ rest.inverted()).to_quaternion()
    return found


class DepthSpan(unittest.TestCase):
    def test_back_and_front_of_the_centre_line_section_at_a_height(self):
        back, front = depth_span(box(-0.05, 0.2, 1.0, 1.5), 1.3)
        self.assertAlmostEqual(back, -0.05, places=3)
        self.assertAlmostEqual(front, 0.2, places=3)

    def test_points_away_from_the_height_or_the_centre_line_are_ignored(self):
        points = np.vstack([box(0.0, 0.1, 1.0, 1.5, width=0.02), [(0.0, -0.5, 1.9), (0.3, -0.4, 1.3)]])
        self.assertAlmostEqual(depth_span(points, 1.3)[1], 0.1, places=3)


class AnatomicalHeads(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = chain_rig()
        self.skull = box(-0.05, 0.15, 1.45, 1.75)
        self.heads = anatomical_heads(self.rig, self.skull)

    def test_only_the_neck_and_head_joints_move(self):
        self.assertEqual(set(self.heads), {'mixamorig:Neck', 'mixamorig:Head'})

    def test_the_head_joint_sits_at_the_skull_base_share_of_the_head_depth(self):
        self.assertAlmostEqual(-self.heads['mixamorig:Head'].y, -0.05 + HEAD_SHARE * 0.2, places=3)

    def test_the_neck_joint_lies_on_the_line_from_the_chest_joint_to_the_head_joint(self):
        chest = self.rig.data.bones['mixamorig:Spine2'].head_local
        neck, head = (self.heads[f'mixamorig:{n}'] for n in ('Neck', 'Head'))
        share = (neck.z - chest.z) / (head.z - chest.z)
        self.assertAlmostEqual(neck.y, chest.y + share * (head.y - chest.y), places=4)

    def test_the_neck_line_starts_at_the_bone_the_neck_grows_from(self):
        reset_scene()
        short = {name: bone for name, bone in CHAIN.items() if name != 'mixamorig:Spine2'}
        short['mixamorig:Neck'] = ('mixamorig:Spine1', (0, 0.1, 1.4), (0, 0.1, 1.5))
        short['mixamorig:LeftShoulder'] = ('mixamorig:Spine1', *CHAIN['mixamorig:LeftShoulder'][1:])
        rig = chain_rig(short)
        heads = anatomical_heads(rig, self.skull)
        chest, neck, head = rig.data.bones['mixamorig:Spine1'].head_local, heads['mixamorig:Neck'], heads['mixamorig:Head']
        share = (neck.z - chest.z) / (head.z - chest.z)
        self.assertAlmostEqual(neck.y, chest.y + share * (head.y - chest.y), places=4)

    def test_heights_and_sides_stay_where_the_rig_had_them(self):
        for name, head in self.heads.items():
            self.assertAlmostEqual(head.z, CHAIN[name][1][2], places=5)
            self.assertAlmostEqual(head.x, CHAIN[name][1][0], places=5)


class KeepDeformation(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = chain_rig()
        self.rig.animation_data_create()
        action = bpy.data.actions.new('bend')
        self.rig.animation_data.action = action
        for frame, angle in ((1, 0.0), (5, 0.5)):
            for name in ('mixamorig:Spine1', 'mixamorig:Neck'):
                bone = self.rig.pose.bones[name]
                bone.rotation_mode = 'QUATERNION'
                bone.rotation_quaternion = Quaternion((1, 0, 0), angle)
                bone.keyframe_insert('rotation_quaternion', frame=frame)
        self.rig.animation_data.action = None
        add_clip(self.rig, 'bend', action)
        self.action = action

    def shown(self, frame):
        self.rig.animation_data.use_nla = False
        self.rig.animation_data.action = self.action
        self.rig.animation_data.action_slot = self.action.slots[0]
        bpy.context.scene.frame_set(frame)

    def moved(self):
        data = self.rig.data
        for name in ('mixamorig:Spine2', 'mixamorig:Neck'):
            data.edit_bones[name].head.y -= 0.05

    def test_every_bone_deforms_by_the_same_rotation_in_every_frame_after_its_rest_moves(self):
        self.shown(5)
        before = deformations(self.rig)
        self.rig.animation_data.action = None
        keep_deformation(self.rig, self.moved)
        self.shown(5)
        after = deformations(self.rig)
        for name, rotation in before.items():
            self.assertLess(rotation.rotation_difference(after[name]).angle, 1e-4, name)

    def test_bones_whose_rest_and_parent_rest_stay_keep_their_keys(self):
        def neck_only():
            self.rig.data.edit_bones['mixamorig:Neck'].use_connect = False
            self.rig.data.edit_bones['mixamorig:Neck'].head.y -= 0.05
        keep_deformation(self.rig, neck_only)
        curves = self.action.layers[0].strips[0].channelbags[0].fcurves
        keyed = {curve.data_path.split('"')[1] for curve in curves}
        self.assertNotIn('mixamorig:Hips', keyed)
        self.assertNotIn('mixamorig:LeftShoulder', keyed)
        self.assertNotIn('mixamorig:Spine2', keyed)
        spine = [curve for curve in curves if '"mixamorig:Spine1"' in curve.data_path]
        self.assertTrue(all(len(curve.keyframe_points) == 2 for curve in spine))

    def test_actions_that_are_not_the_rigs_clips_are_left_alone(self):
        stray = bpy.data.actions.new('stray')
        self.rig.animation_data.action = stray
        self.rig.location = (1.0, 2.0, 3.0)
        self.rig.keyframe_insert('location', frame=1)
        self.rig.animation_data.action = None
        self.rig.location = (0.0, 0.0, 0.0)
        keep_deformation(self.rig, self.moved)
        self.assertEqual(tuple(self.rig.location), (0.0, 0.0, 0.0))

    def test_the_rest_actually_moves(self):
        keep_deformation(self.rig, self.moved)
        self.assertAlmostEqual(self.rig.data.bones['mixamorig:Neck'].head_local.y, 0.05, places=5)


class FitNeck(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = chain_rig()
        fit_neck(self.rig, box(-0.05, 0.15, 1.45, 1.75))

    def test_the_neck_and_head_move_into_the_head_and_neck(self):
        bones = self.rig.data.bones
        self.assertLess(bones['mixamorig:Neck'].head_local.y, 0.1)
        self.assertLess(bones['mixamorig:Head'].head_local.y, 0.0)

    def test_the_spine_bones_keep_their_rest(self):
        for name in ('mixamorig:Spine', 'mixamorig:Spine1', 'mixamorig:Spine2'):
            bone = self.rig.data.bones[name]
            with self.subTest(bone=name):
                self.assertLess((bone.head_local - Vector(CHAIN[name][1])).length, 1e-5)
                self.assertLess((bone.tail_local - Vector(CHAIN[name][2])).length, 1e-5)

    def test_the_neck_runs_to_the_head_joint(self):
        bones = self.rig.data.bones
        self.assertLess((bones['mixamorig:Neck'].tail_local - bones['mixamorig:Head'].head_local).length, 1e-5)

    def test_markers_on_the_head_keep_their_place_on_it(self):
        bones = self.rig.data.bones
        offset = bones['headfront'].head_local - bones['mixamorig:Head'].head_local
        self.assertLess((offset - (Vector(CHAIN['headfront'][1]) - Vector(CHAIN['mixamorig:Head'][1]))).length, 1e-4)

    def test_the_shoulders_stay_put(self):
        self.assertLess((self.rig.data.bones['mixamorig:LeftShoulder'].head_local - Vector(CHAIN['mixamorig:LeftShoulder'][1])).length, 1e-5)
