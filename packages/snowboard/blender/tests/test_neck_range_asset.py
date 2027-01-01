import math
import pathlib
import unittest

import bpy

from common.scene import reset_scene
from meshy_rider.feet import frames, use_action
from meshy_rider.neck_range import EXTENSION, FLEXION, SIDE_BEND, YAW, neck_angles

MODELS = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'models' / 'meshy'
TOLERANCE = math.radians(1)
LIMITS = {
    'yaw': (-YAW, YAW),
    'nod': (-EXTENSION, FLEXION),
    'side': (-SIDE_BEND, SIDE_BEND),
}


class ShippedNeckRangeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        reset_scene()
        bpy.ops.import_scene.gltf(filepath=str(MODELS / 'rider.glb'))
        cls.rig = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
        cls.worst = {}
        for action in sorted(bpy.data.actions, key=lambda action: action.name):
            use_action(cls.rig, action)
            for frame in frames(action):
                bpy.context.scene.frame_set(frame)
                for motion, angle in neck_angles(cls.rig)._asdict().items():
                    low, high = LIMITS[motion]
                    excess = max(low - angle, angle - high)
                    key = (action.name, motion)
                    if excess > cls.worst.get(key, (-math.inf,))[0]:
                        cls.worst[key] = (excess, angle, frame)
        cls.rig.animation_data.action = None
        cls.rig.animation_data.use_nla = True

    def test_no_clip_turns_the_head_past_a_natural_neck_range_against_the_chest(self):
        for (clip, motion), (excess, angle, frame) in sorted(self.worst.items()):
            with self.subTest(clip=clip, motion=motion):
                self.assertLess(excess, TOLERANCE, f'{clip} frame {frame}: head {motion} {math.degrees(angle):+.1f} deg against the chest')


if __name__ == '__main__':
    unittest.main()
