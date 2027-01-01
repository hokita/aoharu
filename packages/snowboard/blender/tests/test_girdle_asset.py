import math
import pathlib
import unittest

import bpy

from common.scene import reset_scene
from meshy_rider.feet import frames, use_action
from meshy_rider.girdle import DEPRESSION, ELEVATION, PROTRACTION, RETRACTION, ROLL, SIDES, girdle_angles

MODELS = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'models' / 'meshy'
TOLERANCE = math.radians(1)
LIMITS = {
    'elevation': (-DEPRESSION, ELEVATION),
    'protraction': (-RETRACTION, PROTRACTION),
    'roll': (-ROLL, ROLL),
}


class ShippedGirdleTest(unittest.TestCase):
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
                for side in SIDES:
                    for motion, angle in girdle_angles(cls.rig, side)._asdict().items():
                        key = (action.name, side, motion)
                        low, high = LIMITS[motion]
                        excess = max(low - angle, angle - high)
                        if excess > cls.worst.get(key, (-math.inf,))[0]:
                            cls.worst[key] = (excess, angle, frame)
        cls.rig.animation_data.action = None
        cls.rig.animation_data.use_nla = True

    def test_no_clip_moves_a_clavicle_outside_the_human_range(self):
        for (clip, side, motion), (excess, angle, frame) in sorted(self.worst.items()):
            with self.subTest(clip=clip, side=side, motion=motion):
                self.assertLess(excess, TOLERANCE, f'{clip} frame {frame}: {side} clavicle {motion} {math.degrees(angle):+.1f} deg')


if __name__ == '__main__':
    unittest.main()
