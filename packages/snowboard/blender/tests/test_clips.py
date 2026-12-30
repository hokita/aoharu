import functools
import json
import pathlib
import struct
import tempfile
import unittest

import bpy

from meshy_rider.clips import merge_clips
from meshy_rider.feet import foot_spread, pin_feet, steady_range
from meshy_rider.fixture import build_rig, export, key_clip
from common.scene import reset_scene

DRIFT = 0.5
PIN_TOLERANCE = 0.02


def glb_json(path):
    data = pathlib.Path(path).read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + length])


@functools.cache
def fixture_files():
    folder = pathlib.Path(tempfile.mkdtemp(prefix='meshy-fixture-'))
    reset_scene()
    build_rig()
    export(folder / 'character.rigged.glb', animations=False)
    clips = {}
    for clip, bend, drift in (('stance', 0.3, 0.0), ('jump', 1.2, DRIFT)):
        reset_scene()
        rig = build_rig()
        key_clip(rig, f'_0199a8f6_{clip}', bend, drift)
        clips[clip] = folder / f'{clip}.glb'
        export(clips[clip], animations=True)
    return folder, clips


def merged():
    folder, clips = fixture_files()
    reset_scene()
    return merge_clips(folder / 'character.rigged.glb', clips)


class MergeClipsTest(unittest.TestCase):
    def test_one_armature_and_one_body_remain(self):
        merged()
        kinds = sorted(obj.type for obj in bpy.data.objects)
        self.assertEqual(kinds, ['ARMATURE', 'MESH'])

    def test_each_clip_becomes_an_action_named_after_it(self):
        rig = merged()
        tracks = {track.name: track.strips[0].action.name for track in rig.animation_data.nla_tracks}
        self.assertEqual(tracks, {'stance': 'stance', 'jump': 'jump'})

    def test_the_exported_file_carries_every_clip(self):
        merged()
        out = pathlib.Path(tempfile.mkdtemp()) / 'rider.glb'
        bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_animation_mode='ACTIONS')
        names = sorted(animation['name'] for animation in glb_json(out)['animations'])
        self.assertEqual(names, ['jump', 'stance'])


class FeetTest(unittest.TestCase):
    def test_spread_changes_when_a_leg_swings_out(self):
        rig = merged()
        spread = foot_spread(rig, bpy.data.actions['jump'])
        self.assertGreater(max(spread) - min(spread), 0.1)

    def test_pinning_keeps_the_feet_at_the_stance_width(self):
        rig = merged()
        width = foot_spread(rig, bpy.data.actions['stance'])[0]
        pin_feet(rig, bpy.data.actions['jump'], width, steady_range(rig, width))
        spread = foot_spread(rig, bpy.data.actions['jump'])
        self.assertLess(max(abs(s - width) for s in spread), PIN_TOLERANCE)
