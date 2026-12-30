import unittest

import bpy

from meshy_rider.drift import remove_drift
from meshy_rider.fixture import build_rig, key_clip, key_drift
from common.scene import reset_scene

DISTANCE = 2.0


def hips_track(rig, action):
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]
    track = []
    for frame in range(1, int(action.frame_range[1]) + 1):
        bpy.context.scene.frame_set(frame)
        track.append((rig.matrix_world @ rig.pose.bones['Hips'].head).copy())
    return track


class RemoveDriftTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()
        self.action = key_clip(self.rig, 'fall', 0.3, 0.0)
        key_drift(self.rig, self.action, DISTANCE)

    def test_the_fixture_drifts_before(self):
        track = hips_track(self.rig, self.action)
        self.assertGreater((track[-1] - track[0]).xy.length, 1.0)

    def test_hips_stay_over_the_start_and_keep_their_height_change(self):
        before = hips_track(self.rig, self.action)
        remove_drift(self.rig, self.action)
        after = hips_track(self.rig, self.action)
        for point in after:
            self.assertLess((point - after[0]).xy.length, 1e-4)
        self.assertAlmostEqual(after[-1].z - after[0].z, before[-1].z - before[0].z, places=4)
