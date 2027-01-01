import pathlib
import unittest

import bpy

from common.scene import reset_scene
from meshy_rider.stretch import zone_damage

MODELS = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'models' / 'meshy'
FRAME_STEP = 12
HIPS = ('mixamorig:Hips',)
MAX_DAMAGED_SHARE = 0.2


class ShippedJacketTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        reset_scene()
        bpy.ops.import_scene.gltf(filepath=str(MODELS / 'rider.glb'))
        rig = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
        cls.damage = zone_damage(rig, bpy.data.objects['jacket'], HIPS, FRAME_STEP)

    def test_every_clip_is_measured(self):
        self.assertGreaterEqual(len(self.damage), 14)

    def test_the_jacket_hem_and_lower_back_hold_their_shape_in_every_clip(self):
        for clip, (share, frame) in self.damage.items():
            with self.subTest(clip=clip):
                self.assertLess(share, MAX_DAMAGED_SHARE, f'{clip} frame {frame}: {share:.0%} of the hip zone is over-stretched or squashed')
