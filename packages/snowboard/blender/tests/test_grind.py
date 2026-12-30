import math
import unittest

import bpy
from mathutils import Vector

from meshy_rider.feet import FRONT, REAR, foot_positions, frames, pin_feet, pose_bone, riding_hip_height, use_action
from meshy_rider.fixture import build_rig, key_clip
from meshy_rider.grind import grind_clip
from common.scene import reset_scene
from test_grab import key_every_rotation

WIDTH = 0.24
UP = Vector((0, 0, 1))
STANCE_KNEE = math.radians(120)


def point(rig, name):
    return rig.matrix_world @ pose_bone(rig, name).head


def board_axes(rig):
    front, back = foot_positions(rig)
    along = front - back
    along.z = 0
    along.normalize()
    return (front + back) / 2, along


def sample(rig, action, measure):
    use_action(rig, action)
    found = []
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        found.append(measure())
    return found


def riding_stance(rig):
    stance = key_clip(rig, 'stance', 0.0, 0.0)
    key_every_rotation(rig, stance)
    height = riding_hip_height(rig, WIDTH, STANCE_KNEE)
    pin_feet(rig, stance, WIDTH, lambda progress: (height, height))
    return stance


class GrindClipTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()
        self.stance = riding_stance(self.rig)
        use_action(self.rig, self.stance)
        bpy.context.scene.frame_set(1)
        self.feet = [p.copy() for p in foot_positions(self.rig)]
        self.hips = point(self.rig, 'Hips').z
        self.clip = grind_clip(self.rig, self.stance, WIDTH)

    def test_is_a_held_two_frame_clip_named_grind(self):
        self.assertEqual(self.clip.name, 'grind')
        self.assertIn('grind', [track.name for track in self.rig.animation_data.nla_tracks])
        self.assertEqual(len(frames(self.clip)), 2)

    def test_holds_both_arms_out_along_the_board_above_the_hips(self):
        for middle, along, front, rear, hips in sample(self.rig, self.clip, lambda: (*board_axes(self.rig), point(self.rig, f'{FRONT}Hand'), point(self.rig, f'{REAR}Hand'), point(self.rig, 'Hips').z)):
            self.assertGreater((front - middle).dot(along), 0.45)
            self.assertLess((rear - middle).dot(along), -0.45)
            self.assertGreater(front.z, hips)
            self.assertGreater(rear.z, hips)

    def test_keeps_both_hands_below_her_head_so_the_chase_camera_sees_her_face(self):
        for front, rear, head in sample(self.rig, self.clip, lambda: (point(self.rig, f'{FRONT}Hand'), point(self.rig, f'{REAR}Hand'), point(self.rig, 'Head').z)):
            self.assertLess(front.z, head - 0.15)
            self.assertLess(rear.z, head - 0.15)

    def test_sinks_lower_than_the_stance_with_the_feet_kept(self):
        for feet, hips in sample(self.rig, self.clip, lambda: ([p.copy() for p in foot_positions(self.rig)], point(self.rig, 'Hips').z)):
            self.assertLess(hips, self.hips - 0.03)
            for side in range(2):
                self.assertLess((feet[side] - self.feet[side]).length, 0.02)
