import math
import unittest

import bpy
from mathutils import Quaternion

from common.scene import reset_scene
from meshy_rider.feet import pose_bone, use_action
from meshy_rider.fixture import build_armature
from meshy_rider.girdle import DEPRESSION, ELEVATION, RETRACTION, ROLL, girdle_angles, limit_girdle
from meshy_rider.posture import turn

FRAME = 1
ARM = ('LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand')
ANGLE_TOLERANCE = math.radians(0.5)
PLACE_TOLERANCE = 0.001
ELBOW_BEND = 60

TIP_UP = (0.0, -1.0, 0.0)
TIP_DOWN = (0.0, 1.0, 0.0)
TIP_BACK = (0.0, 0.0, 1.0)
ALONG = (1.0, 0.0, 0.0)


def keys(action):
    return [tuple(key.co) for curve in action.layers[0].strips[0].channelbags[0].fcurves for key in curve.keyframe_points]


def posed_rig(axis, degrees):
    rig = build_armature()
    rig.animation_data_create()
    action = bpy.data.actions.new('clip')
    rig.animation_data.action = action
    for name in ARM:
        bone = pose_bone(rig, name)
        bone.rotation_mode = 'QUATERNION'
        bone.keyframe_insert('rotation_quaternion', frame=FRAME)
    bpy.context.scene.frame_set(FRAME)
    turn(pose_bone(rig, 'LeftForeArm'), Quaternion(TIP_BACK, math.radians(-ELBOW_BEND)), FRAME)
    turn(pose_bone(rig, 'LeftShoulder'), Quaternion(axis, math.radians(degrees)), FRAME)
    return rig, action


def hand_state(rig):
    bpy.context.scene.frame_set(FRAME)
    hand = pose_bone(rig, 'LeftHand')
    return hand.head.copy(), hand.matrix.to_quaternion()


def limited(rig, action):
    before = hand_state(rig)
    limit_girdle(rig, action)
    use_action(rig, action)
    after = hand_state(rig)
    bpy.context.scene.frame_set(FRAME)
    return girdle_angles(rig, 'Left'), before, after


class LimitGirdle(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def assertHandKept(self, before, after):
        self.assertLess((after[0] - before[0]).length, PLACE_TOLERANCE)
        self.assertLess(math.degrees(after[1].rotation_difference(before[1]).angle), 0.5)

    def test_a_pose_inside_the_range_is_left_alone(self):
        rig, action = posed_rig(TIP_BACK, -12)
        before = keys(action)
        limit_girdle(rig, action)
        after = keys(action)
        self.assertEqual(after, before)

    def test_retraction_past_the_limit_comes_back_to_it(self):
        angles, before, after = limited(*posed_rig(TIP_BACK, 60))
        self.assertAlmostEqual(-angles.protraction, RETRACTION, delta=ANGLE_TOLERANCE)
        self.assertHandKept(before, after)

    def test_elevation_past_the_limit_comes_back_to_it(self):
        angles, before, after = limited(*posed_rig(TIP_UP, 70))
        self.assertAlmostEqual(angles.elevation, ELEVATION, delta=ANGLE_TOLERANCE)
        self.assertHandKept(before, after)

    def test_depression_past_the_limit_comes_back_to_it(self):
        angles, before, after = limited(*posed_rig(TIP_DOWN, 30))
        self.assertAlmostEqual(-angles.elevation, DEPRESSION, delta=ANGLE_TOLERANCE)
        self.assertHandKept(before, after)

    def test_roll_past_the_limit_comes_back_to_it(self):
        angles, before, after = limited(*posed_rig(ALONG, 80))
        self.assertAlmostEqual(abs(angles.roll), ROLL, delta=ANGLE_TOLERANCE)
        self.assertHandKept(before, after)

    def test_the_other_side_mirrors(self):
        rig, action = posed_rig(TIP_BACK, 0)
        bpy.context.scene.frame_set(FRAME)
        turn(pose_bone(rig, 'RightShoulder'), Quaternion(TIP_BACK, math.radians(-60)), FRAME)
        limit_girdle(rig, action)
        use_action(rig, action)
        bpy.context.scene.frame_set(FRAME)
        self.assertAlmostEqual(-girdle_angles(rig, 'Right').protraction, RETRACTION, delta=ANGLE_TOLERANCE)


if __name__ == '__main__':
    unittest.main()
