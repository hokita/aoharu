import json
import pathlib
import struct
import tempfile
import unittest

import bmesh
import bpy

from common.scene import reset_scene
from meshy_rider.clips import import_glb
from meshy_rider.render_inputs import load_rider
from test_seams import split_tube
from test_stretch import bending_rig

GLB_MAGIC = 0x46546C67
JSON_CHUNK = 0x4E4F534A


def export_glb(path):
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB')
    return path


def rider_glb(folder):
    reset_scene()
    split_tube(bending_rig())
    return export_glb(folder / 'rider.glb')


def board_glb(folder):
    reset_scene()
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=0.3)
    mesh = bpy.data.meshes.new('board')
    bm.to_mesh(mesh)
    bm.free()
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('board', mesh))
    return export_glb(folder / 'board.glb')


def ktx2_glb(path):
    document = json.dumps({'asset': {'version': '2.0'}, 'extensionsUsed': ['KHR_texture_basisu']}).encode()
    document += b' ' * (-len(document) % 4)
    header = struct.pack('<III', GLB_MAGIC, 2, 12 + 8 + len(document))
    path.write_bytes(header + struct.pack('<II', len(document), JSON_CHUNK) + document)
    return path


def stray_cube():
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    mesh = bpy.data.meshes.new('Cube')
    bm.to_mesh(mesh)
    bm.free()
    cube = bpy.data.objects.new('Cube', mesh)
    bpy.context.scene.collection.objects.link(cube)
    return cube


class LoadRider(unittest.TestCase):
    def setUp(self):
        self.folder = pathlib.Path(tempfile.mkdtemp(prefix='render-inputs-'))
        self.rider = rider_glb(self.folder)
        self.board = board_glb(self.folder)
        reset_scene()

    def test_only_the_rider_and_the_board_are_left_in_the_scene(self):
        stray_cube()
        rig, board = load_rider(self.rider, self.board)
        meshes = sorted(obj.name for obj in bpy.data.objects if obj.type == 'MESH')
        self.assertEqual(meshes, sorted(['tube', board.name]))
        self.assertEqual(rig.type, 'ARMATURE')

    def test_the_rider_is_joined_at_her_seams(self):
        split = len(next(obj for obj in import_glb(self.rider) if obj.name == 'tube').data.vertices)
        rig, _ = load_rider(self.rider, self.board)
        tube = next(obj for obj in bpy.data.objects if obj.type == 'MESH' and obj.find_armature() is rig)
        self.assertLess(len(tube.data.vertices), split)

    def test_a_rider_with_ktx2_textures_is_refused_with_the_raw_build_to_use(self):
        kept = stray_cube()
        with self.assertRaisesRegex(ValueError, r'KTX2.*rider\.raw\.glb'):
            load_rider(ktx2_glb(self.folder / 'rider.ktx2.glb'), self.board)
        self.assertIn(kept.name, bpy.data.objects)

    def test_a_board_with_ktx2_textures_is_refused_with_the_raw_build_to_use(self):
        with self.assertRaisesRegex(ValueError, r'KTX2.*board\.raw\.glb'):
            load_rider(self.rider, ktx2_glb(self.folder / 'board.ktx2.glb'))


if __name__ == '__main__':
    unittest.main()
