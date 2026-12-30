import math
import unittest

import bpy
from mathutils import Vector

from meshy_rider.feet import HEEL_EDGE, Lean, carve_range, foot_positions, frames, pin_feet, pose_bone, use_action
from meshy_rider.fixture import build_rig, key_clip
from common.scene import reset_scene

WIDTH = 0.24
HEEL = Vector((0, 1, 0))
UP = Vector((0, 0, 1))
HEEL_LEAN = math.radians(30)


def point(rig, name):
    return rig.matrix_world @ pose_bone(rig, name).head


def feet_middle(rig):
    front, back = foot_positions(rig)
    return (front + back) / 2


def roll_over_heel(offset):
    return math.degrees(math.atan2(offset.dot(HEEL), offset.dot(UP)))


def sample(rig, action, measure):
    use_action(rig, action)
    found = []
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        found.append(measure())
    return found


def pinned_clip(lean):
    reset_scene()
    rig = build_rig()
    action = key_clip(rig, 'carve_left', 0.8, 0.0)
    feet = sample(rig, action, lambda: [p.copy() for p in foot_positions(rig)])
    pin_feet(rig, action, WIDTH, carve_range(rig, WIDTH), lean)
    return rig, action, feet


def rolls(rig, action, top, bottom):
    return sample(rig, action, lambda: roll_over_heel(point(rig, top) - bottom(rig)))


class HeelLeanTest(unittest.TestCase):
    def setUp(self):
        upright, action, _ = pinned_clip(None)
        self.upright_hips = rolls(upright, action, 'Hips', feet_middle)
        self.upright_head = rolls(upright, action, 'Head', feet_middle)
        self.rig, self.action, self.feet_before = pinned_clip(Lean(HEEL_EDGE, HEEL_LEAN))

    def test_her_hips_lean_over_the_heel_edge_by_the_lean(self):
        hips = rolls(self.rig, self.action, 'Hips', feet_middle)
        for leaned, upright in zip(hips, self.upright_hips):
            self.assertAlmostEqual(leaned - upright, math.degrees(HEEL_LEAN), delta=3)

    def test_her_head_follows_her_hips_less_far(self):
        head = rolls(self.rig, self.action, 'Head', feet_middle)
        for leaned, upright in zip(head, self.upright_head):
            self.assertGreater(leaned - upright, 10)
            self.assertLess(leaned - upright, math.degrees(HEEL_LEAN) - 2)

    def test_her_feet_stay_on_the_bindings(self):
        feet_after = sample(self.rig, self.action, lambda: [p.copy() for p in foot_positions(self.rig)])
        for before, after in zip(self.feet_before, feet_after):
            for side in range(2):
                self.assertLess((before[side] - after[side]).length, 0.02)
