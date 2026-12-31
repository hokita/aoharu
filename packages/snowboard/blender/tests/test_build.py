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
    build_board,
    build_rider,
)
from meshy_rider.mesh import triangle_count
from meshy_rider.seams import SEAM_ANGLE
from meshy_rider.skin import MARKER_BONES
from meshy_rider.feet import foot_positions, foot_spread
from meshy_rider.fixture import build_rig
from common.export import export_glb
from common.scene import reset_scene
from test_clips import PIN_TOLERANCE, fixture_files, glb_json
from test_lean import feet_middle, point, roll_over_heel, sample


def prepared_mesh_glb(path):
    reset_scene()
    rig = build_rig()
    body = next(child for child in rig.children if child.type == 'MESH')
    world = body.matrix_world.copy()
    body.parent = None
    body.modifiers.clear()
    body.data.transform(world)
    body.matrix_world.identity()
    body.vertex_groups.clear()
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=1, use_grid_fill=True)
    bm.to_mesh(body.data)
    bm.free()
    bpy.data.objects.remove(rig)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB')
    return triangle_count(body)


def raw_folder():
    folder, clips = fixture_files()
    raw = pathlib.Path(tempfile.mkdtemp(prefix='meshy-raw-'))
    shutil.copy(folder / 'character.rigged.glb', raw / 'character.rigged.glb')
    (raw / 'clips').mkdir()
    for name, path in clips.items():
        shutil.copy(path, raw / 'clips' / f'{name}.glb')
    prepared_mesh_glb(raw / 'character.mesh.glb')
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


def hip_rolls(rig, action):
    return sample(rig, action, lambda: roll_over_heel(point(rig, 'Hips') - feet_middle(rig)))


def hand_toe_reach(rig, action):
    def reach():
        front, back = foot_positions(rig)
        along = front - back
        along.z = 0
        toe = along.normalized().cross(Vector((0, 0, 1)))
        return (point(rig, 'LeftHand') - point(rig, 'LeftArm')).dot(toe)
    return sample(rig, action, reach)


class BuildRiderTest(unittest.TestCase):
    def test_exports_every_clip_with_the_feet_pinned(self):
        raw = raw_folder()
        reset_scene()
        rig, _ = build_rider(raw)
        width = foot_spread(rig, bpy.data.actions['stance'])[0]
        spread = foot_spread(rig, bpy.data.actions['jump'])
        self.assertLess(max(abs(s - width) for s in spread), PIN_TOLERANCE)
        out = raw / 'rider.raw.glb'
        export_glb(out)
        names = sorted(a['name'] for a in glb_json(out)['animations'])
        self.assertEqual(names, ['brake', 'grab_indy', 'grab_melon', 'grab_nose', 'grab_tail', 'grind', 'jump', 'press_nose', 'press_tail', 'ready', 'stance', 'wobble'])

    def test_the_left_carve_leans_her_hips_over_the_heel_edge(self):
        raw = raw_folder()
        shutil.copy(raw / 'clips' / 'stance.glb', raw / 'clips' / 'carve_left.glb')
        reset_scene()
        rig, _ = build_rider(raw)
        stance = hip_rolls(rig, bpy.data.actions['stance'])
        carve = hip_rolls(rig, bpy.data.actions['carve_left'])
        for leaned, upright in zip(carve, stance):
            self.assertGreater(leaned - upright, 15)

    def test_each_carve_reaches_her_hands_toward_the_outside_edge(self):
        raw = raw_folder()
        for carve in ('carve_left', 'carve_right'):
            shutil.copy(raw / 'clips' / 'stance.glb', raw / 'clips' / f'{carve}.glb')
        reset_scene()
        rig, _ = build_rider(raw)
        stance = hand_toe_reach(rig, bpy.data.actions['stance'])
        for carve, outward in (('carve_left', 1), ('carve_right', -1)):
            for leaned, upright in zip(hand_toe_reach(rig, bpy.data.actions[carve]), stance):
                self.assertGreater((leaned - upright) * outward, 0.08)

    def test_the_rider_is_one_body_with_palette_samples(self):
        raw = raw_folder()
        reset_scene()
        rig, samples = build_rider(raw)
        parts = [child for child in rig.children if child.type == 'MESH']
        self.assertEqual([part.name for part in parts], ['body'])
        self.assertIn('jacket', samples['regions'])

    def test_the_rider_body_is_the_prepared_source_mesh(self):
        raw = raw_folder()
        want = prepared_mesh_glb(raw / 'character.mesh.glb')
        reset_scene()
        rig, _ = build_rider(raw)
        body = next(child for child in rig.children if child.type == 'MESH')
        self.assertEqual(triangle_count(body), want)

    def test_the_rider_is_reskinned_without_tip_bones(self):
        reset_scene()
        rig, _ = build_rider(raw_folder())
        tips = [bone.name for bone in rig.data.bones if not bone.children]
        self.assertTrue(tips)
        self.assertFalse([name for name in tips if rig.data.bones[name].use_deform and name not in MARKER_BONES])


    def test_the_rider_shades_smoothly_across_her_normal_splits(self):
        reset_scene()
        rig, _ = build_rider(raw_folder())
        mesh = next(child for child in rig.children if child.type == 'MESH').data
        points = {}
        for loop in mesh.loops:
            key = tuple(round(c, 5) for c in mesh.vertices[loop.vertex_index].co)
            points.setdefault(key, []).append(Vector(mesh.corner_normals[loop.index].vector))
        gaps = [
            a.angle(b)
            for normals in points.values()
            for a in normals
            for b in normals
            if 1e-3 < a.angle(b) < SEAM_ANGLE
        ]
        self.assertEqual(gaps, [])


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
