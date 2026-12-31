import unittest

import bpy

from meshy_rider.feet import FRONT, foot_positions, frames, use_action
from meshy_rider.fixture import build_rig
from meshy_rider.grind import hip_height
from meshy_rider.wobble import WOBBLE_FRAMES, wobble_clip
from common.scene import reset_scene
from test_grind import WIDTH, point, riding_stance, sample


class WobbleClipTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()
        self.stance = riding_stance(self.rig)
        use_action(self.rig, self.stance)
        bpy.context.scene.frame_set(1)
        self.feet = [p.copy() for p in foot_positions(self.rig)]
        self.clip = wobble_clip(self.rig, self.stance, WIDTH)

    def test_a_short_looping_clip(self):
        self.assertEqual(self.clip.name, 'wobble')
        self.assertIn('wobble', [track.name for track in self.rig.animation_data.nla_tracks])
        self.assertEqual(len(frames(self.clip)), WOBBLE_FRAMES + 1)

    def test_she_dips_and_comes_back_up(self):
        heights = sample(self.rig, self.clip, lambda: hip_height(self.rig))
        self.assertLess(min(heights), heights[0] - 0.03)
        self.assertAlmostEqual(heights[-1], heights[0], delta=0.005)

    def test_her_arms_flail_for_balance(self):
        hands = sample(self.rig, self.clip, lambda: point(self.rig, f'{FRONT}Hand').z)
        self.assertGreater(max(hands) - min(hands), 0.1)
        self.assertAlmostEqual(hands[-1], hands[0], delta=0.01)

    def test_keeps_her_feet_on_the_board(self):
        for feet in sample(self.rig, self.clip, lambda: [p.copy() for p in foot_positions(self.rig)]):
            for side in range(2):
                self.assertLess((feet[side] - self.feet[side]).length, 0.02)
