import pathlib
import unittest

import bpy

from common.scene import reset_scene
from meshy_rider.fringe import eye_clear_shares

MODELS = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'models' / 'meshy'
MIN_CLEAR_SHARE = 0.95


class ShippedFringeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        reset_scene()
        bpy.ops.import_scene.gltf(filepath=str(MODELS / 'rider.glb'))
        rig = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
        rig.animation_data.action = None
        for bone in rig.pose.bones:
            bone.matrix_basis.identity()
        bpy.context.view_layer.update()
        cls.shares = eye_clear_shares(bpy.data.objects['head'])

    def test_both_eyes_see_past_the_fringe_from_the_side_and_from_above(self):
        for eye, share in self.shares.items():
            with self.subTest(eye=eye):
                self.assertGreaterEqual(share, MIN_CLEAR_SHARE, f'{eye}: {share:.0%} of sight lines clear the hair')


if __name__ == '__main__':
    unittest.main()
