import math
import unittest

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from common.scene import reset_scene
from meshy_rider.face_region import LANDMARKS
from meshy_rider.fringe import SIGHT_ELEVATION, sight_directions, trim_fringe

RIGHT_EYE = Vector(LANDMARKS['right_eye'])
FACE_DEPTH = -0.095
BROW = (1.525, 1.545, -0.118)
LOCK = 0.03


def linked(name, bm):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def face(with_brow=False):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=20, y_segments=25, size=1.0, matrix=Matrix.Translation((0, FACE_DEPTH, 1.525)) @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Diagonal((0.1, 0.125, 1, 1)))
    if with_brow:
        low, high, front = BROW
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((RIGHT_EYE.x, (front + FACE_DEPTH) / 2, (low + high) / 2)) @ Matrix.Diagonal((0.04, FACE_DEPTH - front, high - low, 1)))
    return linked('face', bm)


def strand(x, y, top, bottom, tucked=None):
    bm = bmesh.new()
    rows = 16
    columns = []
    for row in range(rows + 1):
        z = top + (bottom - top) * row / rows
        depth = tucked if tucked is not None and z < BROW[0] else y
        columns.append((bm.verts.new((x - LOCK / 2, depth, z)), bm.verts.new((x + LOCK / 2, depth, z))))
    for (a, b), (c, d) in zip(columns, columns[1:]):
        bm.faces.new((a, b, d, c))
    return linked('hair', bm)


def world_points(obj):
    return [obj.matrix_world @ v.co for v in obj.data.vertices]


def clear_share(hair, eye):
    tree = BVHTree.FromPolygons([tuple(p) for p in world_points(hair)], [tuple(p.vertices) for p in hair.data.polygons])
    rays = [tree.ray_cast(eye + d * 0.001, d, 0.5)[0] is None for d in sight_directions()]
    return sum(rays) / len(rays)


class TrimFringeTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_a_strand_hanging_over_an_eye_ends_above_every_sight_line(self):
        hair = strand(RIGHT_EYE.x, -0.12, 1.58, 1.50)
        self.assertLess(clear_share(hair, RIGHT_EYE), 0.5)
        trim_fringe(hair, face())
        self.assertEqual(clear_share(hair, RIGHT_EYE), 1.0)

    def test_a_strand_off_to_the_side_of_an_eye_clears_the_sight_lines_aimed_at_it(self):
        side = math.radians(30)
        reach = 0.025
        x, y = RIGHT_EYE.x - reach * math.sin(side), RIGHT_EYE.y - reach * math.cos(side)
        hair = strand(x, y, 1.58, 1.50)
        self.assertLess(clear_share(hair, RIGHT_EYE), 1.0)
        trim_fringe(hair, face())
        self.assertEqual(clear_share(hair, RIGHT_EYE), 1.0)

    def test_the_trimmed_strand_keeps_its_root(self):
        hair = strand(RIGHT_EYE.x, -0.12, 1.58, 1.50)
        trim_fringe(hair, face())
        self.assertAlmostEqual(max(p.z for p in world_points(hair)), 1.58, places=6)

    def test_a_strand_beside_the_head_is_untouched(self):
        hair = strand(0.15, -0.05, 1.58, 1.45)
        before = world_points(hair)
        trim_fringe(hair, face())
        self.assertEqual(world_points(hair), before)

    def test_a_strand_above_the_cut_is_untouched(self):
        hair = strand(RIGHT_EYE.x, -0.12, 1.62, 1.56)
        before = world_points(hair)
        trim_fringe(hair, face())
        self.assertEqual(world_points(hair), before)

    def test_no_trimmed_vertex_ends_up_inside_the_brow(self):
        hair = strand(RIGHT_EYE.x, -0.122, 1.58, 1.50, tucked=-0.11)
        brow = face(with_brow=True)
        trim_fringe(hair, brow)
        tree = BVHTree.FromObject(brow, bpy.context.evaluated_depsgraph_get())
        behind = [p for p in world_points(hair) if tree.ray_cast(p, Vector((0, -1, 0)), 0.3)[0] is not None]
        self.assertEqual(behind, [])

    def test_tips_pushed_out_of_the_brow_still_clear_the_sight_lines(self):
        hair = strand(RIGHT_EYE.x, -0.122, 1.58, 1.50, tucked=-0.11)
        trim_fringe(hair, face(with_brow=True))
        self.assertEqual(clear_share(hair, RIGHT_EYE + Vector((0, 0, 0.003))), 1.0)

    def test_sight_lines_reach_thirty_degrees_above_the_face(self):
        self.assertAlmostEqual(max(math.asin(d.z) for d in sight_directions()), SIGHT_ELEVATION, places=6)


if __name__ == '__main__':
    unittest.main()
