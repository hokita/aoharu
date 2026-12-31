import unittest

import bpy

from meshy_rider.brake import brake_clip
from meshy_rider.feet import foot_positions, frames, use_action
from meshy_rider.fixture import build_rig
from common.scene import reset_scene
from test_grind import UP, WIDTH, board_axes, point, riding_stance, sample


def hips_offset(rig):
    middle, along = board_axes(rig)
    heel = -along.cross(UP)
    offset = point(rig, 'Hips') - middle
    return offset.dot(heel), offset.dot(UP)


class BrakeClipTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()
        self.stance = riding_stance(self.rig)
        use_action(self.rig, self.stance)
        bpy.context.scene.frame_set(1)
        self.feet = [p.copy() for p in foot_positions(self.rig)]
        self.heel, self.height = hips_offset(self.rig)
        self.clip = brake_clip(self.rig, self.stance, WIDTH)

    def test_one_held_two_frame_clip(self):
        self.assertEqual(self.clip.name, 'brake')
        self.assertIn('brake', [track.name for track in self.rig.animation_data.nla_tracks])
        self.assertEqual(len(frames(self.clip)), 2)

    def test_she_sits_back_over_her_heel_edge(self):
        for heel, height in sample(self.rig, self.clip, lambda: hips_offset(self.rig)):
            self.assertGreater(heel, self.heel + 0.1)
            self.assertLess(height, self.height - 0.04)

    def test_keeps_her_feet_on_the_board(self):
        for feet in sample(self.rig, self.clip, lambda: [p.copy() for p in foot_positions(self.rig)]):
            for side in range(2):
                self.assertLess((feet[side] - self.feet[side]).length, 0.02)
