import functools
import json
import pathlib
import struct
import tempfile
import unittest

import bpy

from meshy_rider.clips import CLIP_FPS, merge_clips, snap_keys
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
        bpy.context.scene.render.fps = CLIP_FPS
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

    def test_every_key_of_a_thirty_frames_a_second_clip_lands_on_a_whole_frame(self):
        merged()
        keys = [
            key.co.x
            for action in bpy.data.actions
            for curve in action.layers[0].strips[0].channelbags[0].fcurves
            for key in curve.keyframe_points
        ]
        self.assertTrue(keys)
        off_frame = [frame for frame in keys if frame != round(frame)]
        self.assertFalse(off_frame[:5], f'{len(off_frame)} keys off whole frames')

    def test_the_exported_file_carries_every_clip(self):
        merged()
        out = pathlib.Path(tempfile.mkdtemp()) / 'rider.glb'
        bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_animation_mode='ACTIONS')
        names = sorted(animation['name'] for animation in glb_json(out)['animations'])
        self.assertEqual(names, ['jump', 'stance'])


class SnapKeysTest(unittest.TestCase):
    def test_keys_a_hair_off_a_whole_frame_move_onto_it_so_later_keys_replace_them(self):
        reset_scene()
        rig = build_rig()
        action = key_clip(rig, 'stance', 0.3, 0.0)
        curve = next(c for c in action.layers[0].strips[0].channelbags[0].fcurves if 'LeftLeg' in c.data_path)
        curve.keyframe_points[1].co.x = 11.9999998
        snap_keys(action)
        self.assertEqual([key.co.x for key in curve.keyframe_points], [1.0, 12.0, 24.0])
        bone = rig.pose.bones['LeftLeg']
        bone.keyframe_insert('rotation_euler', frame=12, index=curve.array_index)
        self.assertEqual(len(curve.keyframe_points), 3)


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
