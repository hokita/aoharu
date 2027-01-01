import math
import unittest

import bpy
from mathutils import Quaternion

from common.scene import reset_scene
from meshy_rider.feet import pose_bone, use_action
from meshy_rider.fixture import build_armature
from meshy_rider.neck_range import EXTENSION, SIDE_BEND, YAW, limit_neck, neck_angles
from meshy_rider.posture import face, turn

FRAME = 1
KEYED = ('Spine', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand')
ANGLE_TOLERANCE = math.radians(0.5)
PLACE_TOLERANCE = 0.001
ELBOW_BEND = math.radians(60)

UP = (0.0, 0.0, 1.0)
TOP_BACK = (-1.0, 0.0, 0.0)
TOP_SIDE = (0.0, 1.0, 0.0)


def keys(action):
    return [tuple(key.co) for curve in action.layers[0].strips[0].channelbags[0].fcurves for key in curve.keyframe_points]


def posed_rig(axis, degrees, nod=0):
    rig = build_armature()
    rig.animation_data_create()
    action = bpy.data.actions.new('clip')
    rig.animation_data.action = action
    for name in KEYED:
        bone = pose_bone(rig, name)
        bone.rotation_mode = 'QUATERNION'
        bone.keyframe_insert('rotation_quaternion', frame=FRAME)
    bpy.context.scene.frame_set(FRAME)
    turn(pose_bone(rig, 'LeftForeArm'), Quaternion(UP, -ELBOW_BEND), FRAME)
    turn(pose_bone(rig, 'RightForeArm'), Quaternion(UP, ELBOW_BEND), FRAME)
    turn(pose_bone(rig, 'Head'), Quaternion(axis, math.radians(degrees)), FRAME)
    if nod:
        turn(pose_bone(rig, 'Head'), Quaternion(TOP_BACK, math.radians(nod)), FRAME)
    return rig, action


def state(rig):
    bpy.context.scene.frame_set(FRAME)
    return {
        'face': face(rig).normalized(),
        'chest': pose_bone(rig, 'Spine').matrix.to_quaternion(),
        'neck': pose_bone(rig, 'Neck').matrix.to_quaternion(),
        'wrists': [pose_bone(rig, f'{side}Hand').head.copy() for side in ('Left', 'Right')],
    }


def limited(rig, action):
    before = state(rig)
    limit_neck(rig, action)
    use_action(rig, action)
    after = state(rig)
    return neck_angles(rig), before, after


def degrees_between(first, second):
    return math.degrees(first.rotation_difference(second).angle)


class LimitNeck(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_a_head_turn_inside_the_range_is_left_alone(self):
        rig, action = posed_rig(UP, 40)
        before = keys(action)
        limit_neck(rig, action)
        self.assertEqual(keys(action), before)

    def test_yaw_past_the_limit_is_taken_by_the_chest_and_the_look_stays(self):
        angles, before, after = limited(*posed_rig(UP, 80))
        self.assertAlmostEqual(angles.yaw, YAW, delta=ANGLE_TOLERANCE)
        self.assertLess(math.degrees(before['face'].angle(after['face'])), 0.5)
        self.assertAlmostEqual(degrees_between(before['chest'], after['chest']), 80 - math.degrees(YAW), delta=0.5)

    def test_a_nodding_look_stays_when_the_chest_takes_the_yaw(self):
        angles, before, after = limited(*posed_rig(UP, 80, nod=20))
        self.assertAlmostEqual(angles.yaw, YAW, delta=ANGLE_TOLERANCE)
        self.assertLess(math.degrees(before['face'].angle(after['face'])), 0.5)

    def test_the_hands_stay_where_they_were_when_the_chest_turns(self):
        _, before, after = limited(*posed_rig(UP, 80))
        for held, placed in zip(before['wrists'], after['wrists']):
            self.assertLess((placed - held).length, PLACE_TOLERANCE)

    def test_the_neck_keeps_its_own_turn_against_the_chest(self):
        _, before, after = limited(*posed_rig(UP, 80))
        self.assertAlmostEqual(
            degrees_between(before['chest'], before['neck']), degrees_between(after['chest'], after['neck']), delta=0.5)

    def test_looking_up_past_the_limit_comes_back_to_it_and_the_chest_stays(self):
        angles, before, after = limited(*posed_rig(TOP_BACK, 75))
        self.assertAlmostEqual(-angles.nod, EXTENSION, delta=ANGLE_TOLERANCE)
        self.assertLess(degrees_between(before['chest'], after['chest']), 0.01)

    def test_side_bend_past_the_limit_comes_back_to_it(self):
        angles, _, _ = limited(*posed_rig(TOP_SIDE, 45))
        self.assertAlmostEqual(abs(angles.side), SIDE_BEND, delta=ANGLE_TOLERANCE)


if __name__ == '__main__':
    unittest.main()
