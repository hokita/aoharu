import math
import unittest

import bpy
from mathutils import Vector

from meshy_rider.feet import foot_positions, frames, pin_feet, pose_bone, riding_hip_height, use_action
from meshy_rider.fixture import CLIP_FRAMES, build_rig, key_clip
from meshy_rider.grab import GRABS, grab_clip
from common.scene import reset_scene

WIDTH = 0.24
UP = Vector((0, 0, 1))
TUCK_KNEE = math.radians(25)


def point(rig, name):
    return rig.matrix_world @ pose_bone(rig, name).head


def board_spot(rig, offset):
    front, back = foot_positions(rig)
    along = front - back
    along.z = 0
    along.normalize()
    toe = along.cross(UP)
    along_by, toe_by, up_by = offset
    return (front + back) / 2 + along * along_by + toe * toe_by + UP * up_by


def sample(rig, action, measure):
    use_action(rig, action)
    found = []
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        found.append(measure())
    return found


def key_every_rotation(rig, action):
    rig.animation_data.action = action
    for bone in rig.pose.bones:
        path = 'rotation_quaternion' if bone.rotation_mode == 'QUATERNION' else 'rotation_euler'
        for frame in (1, CLIP_FRAMES):
            bone.keyframe_insert(path, frame=frame)


def tucked_jump(rig):
    jump = key_clip(rig, 'jump', 0.0, 0.0)
    key_every_rotation(rig, jump)
    height = riding_hip_height(rig, WIDTH, TUCK_KNEE)
    pin_feet(rig, jump, WIDTH, lambda progress: (height, height))
    return jump


class GrabClipTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()
        self.jump = tucked_jump(self.rig)
        self.feet = sample(self.rig, self.jump, lambda: [p.copy() for p in foot_positions(self.rig)])[-1]
        self.clips = {name: grab_clip(self.rig, self.jump, name, grab, WIDTH) for name, grab in GRABS.items()}

    def test_there_is_one_held_clip_per_grab(self):
        self.assertEqual(sorted(self.clips), ['grab_indy', 'grab_melon', 'grab_nose', 'grab_tail'])
        tracks = [track.name for track in self.rig.animation_data.nla_tracks]
        for name, clip in self.clips.items():
            self.assertEqual(clip.name, name)
            self.assertIn(name, tracks)

    def test_the_grabbing_hand_is_on_its_spot(self):
        for name, grab in GRABS.items():
            gaps = sample(self.rig, self.clips[name], lambda: (point(self.rig, f'{grab.hand}Hand') - board_spot(self.rig, grab.spot)).length)
            self.assertLess(max(gaps), 0.03, (name, gaps))

    def test_the_feet_stay_where_the_jump_ends(self):
        for name in GRABS:
            for feet in sample(self.rig, self.clips[name], lambda: [p.copy() for p in foot_positions(self.rig)]):
                for side in range(2):
                    self.assertLess((feet[side] - self.feet[side]).length, 0.02, name)

    def test_the_free_hand_rises_above_the_grabbing_hand(self):
        for name, grab in GRABS.items():
            free = 'Left' if grab.hand == 'Right' else 'Right'
            lifts = sample(self.rig, self.clips[name], lambda: point(self.rig, f'{free}Hand').z - point(self.rig, f'{grab.hand}Hand').z)
            self.assertGreater(min(lifts), 0.2, name)

    def test_the_pose_is_held(self):
        for name, grab in GRABS.items():
            hands = sample(self.rig, self.clips[name], lambda: point(self.rig, f'{grab.hand}Hand'))
            self.assertLess((hands[0] - hands[-1]).length, 0.001, name)

    def test_each_clip_is_two_frames_long(self):
        for name, clip in self.clips.items():
            counts = {len(curve.keyframe_points) for curve in clip.layers[0].strips[0].channelbags[0].fcurves}
            self.assertEqual(counts, {2}, name)
            start, end = clip.frame_range
            self.assertEqual(end - start, 1, name)

    def test_the_jump_is_left_as_it_was(self):
        feet = sample(self.rig, self.jump, lambda: point(self.rig, 'RightHand'))
        self.assertGreater((feet[-1] - board_spot(self.rig, GRABS['grab_indy'].spot)).length, 0.1)
