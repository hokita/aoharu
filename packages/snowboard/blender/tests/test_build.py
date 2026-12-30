import pathlib
import shutil
import tempfile
import unittest

import bmesh
import bpy
from mathutils import Vector

from meshy_rider.build import (
    BOARD_HEIGHT,
    BOARD_LENGTH,
    BOARD_TRIANGLES,
    PART_TRIANGLES,
    build_board,
    build_rider,
)
from meshy_rider.fixture import export_head
from meshy_rider.mesh import triangle_count
from meshy_rider.feet import foot_spread
from common.export import export_glb
from common.scene import reset_scene
from test_clips import PIN_TOLERANCE, fixture_files, glb_json


def raw_folder():
    folder, clips = fixture_files()
    raw = pathlib.Path(tempfile.mkdtemp(prefix='meshy-raw-'))
    shutil.copy(folder / 'character.rigged.glb', raw / 'character.rigged.glb')
    (raw / 'clips').mkdir()
    for name, path in clips.items():
        shutil.copy(path, raw / 'clips' / f'{name}.glb')
    export_head(raw / 'head.glb')
    return raw


def thick_board_glb(folder, scale=(0.3, 0.07, 0.01)):
    reset_scene()
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=40, use_grid_fill=True)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    mesh = bpy.data.meshes.new('board')
    bm.to_mesh(mesh)
    bm.free()
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('board', mesh))
    path = folder / 'board.glb'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB')
    return path


class BuildRiderTest(unittest.TestCase):
    def test_exports_every_clip_with_the_feet_pinned(self):
        raw = raw_folder()
        reset_scene()
        rig = build_rider(raw)
        width = foot_spread(rig, bpy.data.actions['stance'])[0]
        spread = foot_spread(rig, bpy.data.actions['jump'])
        self.assertLess(max(abs(s - width) for s in spread), PIN_TOLERANCE)
        out = raw / 'rider.raw.glb'
        export_glb(out)
        names = sorted(a['name'] for a in glb_json(out)['animations'])
        self.assertEqual(names, ['jump', 'stance'])

    def test_the_new_head_rides_on_the_rig_without_a_helmet(self):
        raw = raw_folder()
        reset_scene()
        rig = build_rider(raw)
        parts = {child.name: child for child in rig.children if child.type == 'MESH'}
        self.assertEqual(sorted(parts), ['body', 'head'])
        for name, part in parts.items():
            self.assertLessEqual(triangle_count(part), PART_TRIANGLES[name])
        self.assertLessEqual(sum(PART_TRIANGLES.values()), 24_000)
        self.assertGreaterEqual(PART_TRIANGLES['head'], 10_000)


class BuildBoardTest(unittest.TestCase):
    def test_board_is_scaled_to_length_and_trimmed(self):
        folder = pathlib.Path(tempfile.mkdtemp(prefix='meshy-board-'))
        source = thick_board_glb(folder)
        reset_scene()
        board = build_board(source)
        corners = [board.matrix_world @ Vector(c) for c in board.bound_box]
        size = [max(c[i] for c in corners) - min(c[i] for c in corners) for i in range(3)]
        self.assertAlmostEqual(max(size), BOARD_LENGTH, places=3)
        centre = sum(corners, Vector()) / 8
        self.assertLess(centre.length, 1e-3)
        triangles = sum(len(p.vertices) - 2 for p in board.data.polygons)
        self.assertLessEqual(triangles, BOARD_TRIANGLES)

    def test_a_board_standing_on_its_edge_is_laid_flat_and_thinned(self):
        folder = pathlib.Path(tempfile.mkdtemp(prefix='meshy-board-'))
        source = thick_board_glb(folder, scale=(0.3, 0.02, 0.07))
        reset_scene()
        board = build_board(source)
        width, depth, height = board.dimensions
        self.assertAlmostEqual(width, BOARD_LENGTH, places=3)
        self.assertGreater(depth, 0.3)
        self.assertLessEqual(height, BOARD_HEIGHT + 1e-6)
