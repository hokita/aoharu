import unittest

import bpy

from meshy_rider.feet import foot_positions, frames, use_action
from meshy_rider.fixture import build_rig
from meshy_rider.press import PRESSES, press_clip
from common.scene import reset_scene
from test_grind import WIDTH, board_axes, point, riding_stance, sample


class PressClipTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()
        self.stance = riding_stance(self.rig)
        use_action(self.rig, self.stance)
        bpy.context.scene.frame_set(1)
        self.feet = [p.copy() for p in foot_positions(self.rig)]
        middle, along = board_axes(self.rig)
        self.hips_along = (point(self.rig, 'Hips') - middle).dot(along)
        self.clips = {name: press_clip(self.rig, self.stance, name, lean, WIDTH) for name, lean in PRESSES.items()}

    def test_one_held_two_frame_clip_per_end(self):
        self.assertEqual(sorted(self.clips), ['press_nose', 'press_tail'])
        tracks = [track.name for track in self.rig.animation_data.nla_tracks]
        for name, clip in self.clips.items():
            self.assertEqual(clip.name, name)
            self.assertIn(name, tracks)
            self.assertEqual(len(frames(clip)), 2)

    def test_moves_her_hips_over_the_pressed_end(self):
        def hips_along():
            middle, along = board_axes(self.rig)
            return (point(self.rig, 'Hips') - middle).dot(along)

        for shift in sample(self.rig, self.clips['press_nose'], hips_along):
            self.assertGreater(shift, self.hips_along + 0.08)
        for shift in sample(self.rig, self.clips['press_tail'], hips_along):
            self.assertLess(shift, self.hips_along - 0.08)

    def test_keeps_her_feet_on_the_board(self):
        for clip in self.clips.values():
            for feet in sample(self.rig, clip, lambda: [p.copy() for p in foot_positions(self.rig)]):
                for side in range(2):
                    self.assertLess((feet[side] - self.feet[side]).length, 0.02)
