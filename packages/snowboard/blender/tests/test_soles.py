import math
import unittest

import bpy

from meshy_rider.feet import SIDES, foot_positions, pose_bone
from meshy_rider.fixture import build_rig
from meshy_rider.soles import board_frame, flatten_feet, rest_feet, sole_points
from common.scene import reset_scene
from test_grind import riding_stance, sample

FLAT = 0.017


def foot_turn(rig, side):
    front, back = foot_positions(rig)
    world = (rig.matrix_world @ pose_bone(rig, f'{side}Foot').matrix).to_3x3().normalized()
    return board_frame(*sole_points(front, back)).inverted() @ world


def turned_by(one, other):
    angle = one.to_quaternion().rotation_difference(other.to_quaternion()).angle
    return min(angle, 2 * math.pi - angle)


def off_flat(rig, rest):
    return [turned_by(foot_turn(rig, side), rest[side]) for side in SIDES]


class FlattenFeetTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()
        self.rest = rest_feet(self.rig)
        self.stance = riding_stance(self.rig)

    def test_bent_knees_tip_the_feet_before_flattening(self):
        tilts = sample(self.rig, self.stance, lambda: off_flat(self.rig, self.rest))
        self.assertGreater(max(max(tilt) for tilt in tilts), 0.1)

    def test_keeps_each_foot_as_it_stood_at_rest_against_the_board(self):
        flatten_feet(self.rig, self.stance, self.rest)
        for tilt in sample(self.rig, self.stance, lambda: off_flat(self.rig, self.rest)):
            self.assertLess(max(tilt), FLAT)

    def test_leaves_the_ankles_where_they_were(self):
        before = sample(self.rig, self.stance, lambda: [p.copy() for p in foot_positions(self.rig)])
        flatten_feet(self.rig, self.stance, self.rest)
        after = sample(self.rig, self.stance, lambda: [p.copy() for p in foot_positions(self.rig)])
        for was, now in zip(before, after):
            for side in range(2):
                self.assertLess((was[side] - now[side]).length, 0.001)

    def test_hands_the_clip_back_to_the_nla(self):
        flatten_feet(self.rig, self.stance, self.rest)
        self.assertIsNone(self.rig.animation_data.action)
        self.assertTrue(self.rig.animation_data.use_nla)
