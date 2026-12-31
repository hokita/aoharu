import pathlib
import unittest

import bpy

from meshy_rider.soles import board_top, sole_gaps
from common.scene import reset_scene

MODELS = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'models' / 'meshy'
TOLERANCE = 0.01


class ShippedSolesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        reset_scene()
        bpy.ops.import_scene.gltf(filepath=str(MODELS / 'board.glb'))
        cls.top = board_top(next(o for o in bpy.context.scene.objects if o.type == 'MESH'))
        reset_scene()
        bpy.ops.import_scene.gltf(filepath=str(MODELS / 'rider.glb'))
        rig = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
        body = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
        cls.gaps = sole_gaps(rig, body, cls.top)

    def test_every_clip_is_measured(self):
        self.assertGreaterEqual(len(self.gaps), 14)

    def test_heels_and_toes_rest_on_the_board_in_every_frame_of_every_clip(self):
        for clip, frames in self.gaps.items():
            gap, frame, part = max((abs(g), f, p) for f, gaps in frames.items() for p, g in gaps.items())
            with self.subTest(clip=clip):
                self.assertLess(gap, TOLERANCE, f'{clip} frame {frame}: {part} {gap * 100:.1f} cm off the board')
