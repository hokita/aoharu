import math
import unittest

import bpy
from mathutils import Vector

from meshy_rider.feet import foot_positions, frames, CARVE_KNEE, carve_range, landing_range, pin_feet, pose_bone, steady_range, use_action
from meshy_rider.fixture import CLIP_FRAMES, build_rig, key_clip
from meshy_rider.posture import HEAD_PITCH, HEAD_TURN_LIMIT, HEEL_SIDE, TOE_SIDE, ride_posture
from common.scene import reset_scene

WIDTH = 0.24
UP = Vector((0, 0, 1))


def point(rig, name, end='head'):
    return rig.matrix_world @ getattr(pose_bone(rig, name), end)


def knee_angle(rig, side):
    thigh = point(rig, f'{side}Leg') - point(rig, f'{side}UpLeg')
    shin = point(rig, f'{side}Foot') - point(rig, f'{side}Leg')
    return 180 - math.degrees(thigh.angle(shin))


def board_axis(rig):
    front, back = foot_positions(rig)
    axis = front - back
    axis.z = 0
    return axis.normalized()


def chest_forward(rig, face):
    line = point(rig, 'LeftArm') - point(rig, 'RightArm')
    line.z = 0
    forward = UP.cross(line).normalized()
    return forward if forward.dot(face) > 0 else -forward


def sample(rig, action, measure):
    use_action(rig, action)
    found = []
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        found.append(measure())
    return found


def key_pose(rig, action, bone, euler):
    rig.animation_data.action = action
    target = rig.pose.bones[bone]
    target.rotation_mode = 'XYZ'
    for frame in (1, CLIP_FRAMES):
        target.rotation_euler = euler
        target.keyframe_insert('rotation_euler', frame=frame)


class SettleHipsTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()

    def test_straight_legs_settle_into_a_riding_crouch_with_the_feet_kept(self):
        action = key_clip(self.rig, 'stance', 0.0, 0.0)
        feet_before = sample(self.rig, action, lambda: [p.copy() for p in foot_positions(self.rig)])
        pin_feet(self.rig, action, WIDTH, steady_range(self.rig, WIDTH))
        knees = sample(self.rig, action, lambda: knee_angle(self.rig, 'Left'))
        self.assertTrue(all(95 <= knee <= 115 for knee in knees), knees)
        feet_after = sample(self.rig, action, lambda: [p.copy() for p in foot_positions(self.rig)])
        for before, after in zip(feet_before, feet_after):
            self.assertLess((before[0] - after[0]).length, 0.02)

    def test_a_crouch_deeper_than_the_riding_height_is_kept(self):
        action = key_clip(self.rig, 'landing', 1.4, 0.0)
        middle = CLIP_FRAMES // 2
        hips = lambda: point(self.rig, 'Hips').z
        before = sample(self.rig, action, hips)[middle - 1]
        pin_feet(self.rig, action, WIDTH, steady_range(self.rig, WIDTH))
        self.assertLessEqual(sample(self.rig, action, hips)[middle - 1], before + 0.01)

    def test_the_landing_absorbs_deeper_early_then_rises_back(self):
        action = key_clip(self.rig, 'landing', 0.0, 0.0)
        pin_feet(self.rig, action, WIDTH, landing_range(self.rig, WIDTH))
        knees = sample(self.rig, action, lambda: knee_angle(self.rig, 'Left'))
        deepest = knees.index(min(knees))
        self.assertLess(min(knees), 85)
        self.assertLess(deepest, len(knees) // 2)
        self.assertGreater(knees[-1], 95)

    def test_a_carve_squat_rises_to_an_edging_crouch(self):
        action = key_clip(self.rig, 'carve_right', 1.9, 0.0)
        pin_feet(self.rig, action, WIDTH, carve_range(self.rig, WIDTH))
        knees = sample(self.rig, action, lambda: knee_angle(self.rig, 'Left'))
        self.assertGreater(min(knees), math.degrees(CARVE_KNEE) - 6)


class RidePostureTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()
        self.action = key_clip(self.rig, 'stance', 0.0, 0.0)

    def test_spread_arms_hang_relaxed_with_the_front_hand_toward_the_nose(self):
        ride_posture(self.rig, self.action)

        def arms():
            down = {side: math.degrees((point(self.rig, f'{side}ForeArm') - point(self.rig, f'{side}Arm')).angle(-UP)) for side in ('Left', 'Right')}
            reach = (point(self.rig, 'LeftHand') - point(self.rig, 'LeftArm')).dot(board_axis(self.rig))
            return down, reach, point(self.rig, 'LeftHand').z, point(self.rig, 'RightHand').z

        for down, reach, front_z, rear_z in sample(self.rig, self.action, arms):
            self.assertLess(max(down.values()), 60, down)
            self.assertGreater(down['Left'], 25, down)
            self.assertGreater(reach, 0.2)
            self.assertLess(rear_z, front_z)

    def test_a_drooped_head_looks_up_along_the_travel_direction(self):
        key_pose(self.rig, self.action, 'Head', (0.8, 0, 0))
        ride_posture(self.rig, self.action)

        def gaze():
            face = point(self.rig, 'headfront', 'tail') - point(self.rig, 'headfront')
            flat = face.copy()
            flat.z = 0
            return math.degrees(math.asin(face.normalized().z)), math.degrees(flat.angle(board_axis(self.rig))), math.degrees(flat.angle(chest_forward(self.rig, flat)))

        for pitch, heading, turn in sample(self.rig, self.action, gaze):
            self.assertAlmostEqual(pitch, math.degrees(HEAD_PITCH), delta=5)
            self.assertLess(heading, 60)
            self.assertLess(turn, math.degrees(HEAD_TURN_LIMIT) + 3)

    def test_twisted_shoulders_come_back_near_the_board_line(self):
        key_pose(self.rig, self.action, 'Spine', (0, math.radians(50), 0))
        ride_posture(self.rig, self.action)

        def twist():
            line = point(self.rig, 'LeftArm') - point(self.rig, 'RightArm')
            line.z = 0
            return math.degrees(line.angle(board_axis(self.rig)))

        self.assertTrue(all(angle < 20 for angle in sample(self.rig, self.action, twist)))


def hand_reach(rig, action, lean):
    ride_posture(rig, action, lean)

    def reach():
        along = board_axis(rig)
        toe = along.cross(UP)
        front = point(rig, 'LeftHand') - point(rig, 'LeftArm')
        rear = point(rig, 'RightHand') - point(rig, 'RightArm')
        return front.dot(toe), rear.dot(toe), front.dot(along), front.z

    return sample(rig, action, reach)


class ArmCounterbalanceTest(unittest.TestCase):
    def reach(self, lean):
        reset_scene()
        rig = build_rig()
        return hand_reach(rig, key_clip(rig, 'stance', 0.0, 0.0), lean)

    def test_leaning_over_the_heel_reaches_both_hands_toward_the_toe_edge(self):
        for leaned, upright in zip(self.reach(HEEL_SIDE), self.reach(0)):
            self.assertGreater(leaned[0], upright[0] + 0.08)
            self.assertGreater(leaned[1], upright[1] + 0.08)

    def test_leaning_over_the_toes_reaches_both_hands_toward_the_heel_edge(self):
        for leaned, upright in zip(self.reach(TOE_SIDE), self.reach(0)):
            self.assertLess(leaned[0], upright[0] - 0.08)
            self.assertLess(leaned[1], upright[1] - 0.08)

    def test_a_carve_leads_with_the_front_hand_and_lifts_it(self):
        upright = self.reach(0)
        for lean in (HEEL_SIDE, TOE_SIDE):
            for leaned, still in zip(self.reach(lean), upright):
                self.assertGreater(leaned[2], still[2] + 0.03)
                self.assertGreater(leaned[3], still[3] + 0.03)
