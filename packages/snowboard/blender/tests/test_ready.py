import math
import unittest

import bpy
from mathutils import Vector

from meshy_rider.feet import foot_positions, frames, pose_bone, use_action
from meshy_rider.fixture import build_rig, key_clip
from meshy_rider.ready import READY, READY_KNEE, ready_clip
from common.scene import reset_scene

WIDTH = 0.24
UP = Vector((0, 0, 1))


def point(rig, name, end='head'):
    return rig.matrix_world @ getattr(pose_bone(rig, name), end)


def knee_angle(rig, side):
    thigh = point(rig, f'{side}Leg') - point(rig, f'{side}UpLeg')
    shin = point(rig, f'{side}Foot') - point(rig, f'{side}Leg')
    return 180 - math.degrees(thigh.angle(shin))


def chest(rig):
    line = point(rig, 'LeftArm') - point(rig, 'RightArm')
    line.z = 0
    return UP.cross(line).normalized()


def face(rig):
    looking = point(rig, 'headfront', 'tail') - point(rig, 'headfront')
    looking.z = 0
    return looking.normalized()


def sample(rig, action, measure):
    use_action(rig, action)
    found = []
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        found.append(measure())
    return found


class ReadyClipTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()
        self.stance = key_clip(self.rig, 'stance', 0.0, 0.3)
        self.ready = ready_clip(self.rig, self.stance, WIDTH)

    def test_it_is_a_new_clip_as_long_as_the_stance(self):
        self.assertEqual(self.ready.name, READY)
        self.assertEqual(tuple(self.ready.frame_range), tuple(self.stance.frame_range))
        self.assertIn(READY, [track.name for track in self.rig.animation_data.nla_tracks])

    def test_she_stands_with_soft_knees_and_her_feet_on_the_bindings(self):
        knees = sample(self.rig, self.ready, lambda: knee_angle(self.rig, 'Left'))
        self.assertTrue(all(math.degrees(READY_KNEE) - 5 < knee < 175 for knee in knees), knees)
        spreads = sample(self.rig, self.ready, lambda: (foot_positions(self.rig)[0] - foot_positions(self.rig)[1]).length)
        self.assertLess(max(abs(spread - WIDTH) for spread in spreads), 0.02)

    def test_her_arms_hang_beside_her(self):
        def arms():
            return [math.degrees((point(self.rig, f'{side}Hand') - point(self.rig, f'{side}Arm')).angle(-UP)) for side in ('Left', 'Right')]

        for angles in sample(self.rig, self.ready, arms):
            self.assertLess(max(angles), 25, angles)

    def test_she_faces_where_her_chest_faces(self):
        for turn in sample(self.rig, self.ready, lambda: math.degrees(face(self.rig).angle(chest(self.rig)))):
            self.assertLess(min(turn, 180 - turn), 10)

    def test_she_breathes_in_a_loop_that_ends_where_it_starts(self):
        heights = sample(self.rig, self.ready, lambda: point(self.rig, 'Head').z)
        self.assertGreater(max(heights) - min(heights), 0.003)
        self.assertAlmostEqual(heights[0], heights[-1], delta=0.001)

    def test_the_stance_is_left_as_it_was(self):
        drift = sample(self.rig, self.stance, lambda: pose_bone(self.rig, 'LeftUpLeg').rotation_euler.y)
        self.assertGreater(max(drift) - min(drift), 0.25)
