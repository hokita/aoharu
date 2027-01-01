import pathlib
import unittest

import bpy

from common.scene import reset_scene
from meshy_rider.neck import neck_views

MODELS = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'models' / 'meshy'
FRAME_STEP = 12
MAX_INSIDE_SHARE = 0.12
MIN_PART_VERTICES = 100


class ShippedNeckTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        reset_scene()
        bpy.ops.import_scene.gltf(filepath=str(MODELS / 'rider.glb'))
        rig = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
        rig.animation_data.action = None
        for bone in rig.pose.bones:
            bone.matrix_basis.identity()
        bpy.context.view_layer.update()
        parts = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH' and len(o.data.vertices) >= MIN_PART_VERTICES}
        cls.views = neck_views(rig, parts, FRAME_STEP)

    def test_every_clip_is_measured(self):
        self.assertGreaterEqual(len(self.views), 14)

    def test_no_view_through_the_collar_opening_sees_inside_the_jacket_in_any_clip(self):
        for clip, frames in self.views.items():
            share, frame = max((s, f) for f, s in frames.items())
            with self.subTest(clip=clip):
                self.assertLess(share, MAX_INSIDE_SHARE, f'{clip} frame {frame}: {share:.0%} of views into the collar see inside the jacket')
