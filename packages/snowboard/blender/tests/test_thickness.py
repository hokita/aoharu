import unittest

import bmesh
import bpy

from common.scene import reset_scene
from meshy_rider.thickness import add_lip, edge_key, open_edges, seam_edges, thicken_openings

THICKNESS = 0.01


def strip(count):
    verts = [(x, 0, z) for z in (0, 1) for x in range(count + 1)]
    faces = [(i, i + 1, count + 2 + i, count + 1 + i) for i in range(count)]
    mesh = bpy.data.meshes.new('strip')
    mesh.from_pydata(verts, [], faces)
    mesh.uv_layers.new()
    obj = bpy.data.objects.new('strip', mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def boundary_edges(obj):
    edit = bmesh.new()
    edit.from_mesh(obj.data)
    count = sum(1 for edge in edit.edges if edge.is_boundary)
    edit.free()
    return count


class ThickenOpeningsTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_a_sheet_open_all_round_becomes_a_closed_shell(self):
        obj = strip(3)
        thicken_openings(obj, open_edges(obj), THICKNESS, 10.0)
        self.assertEqual((len(obj.data.polygons), boundary_edges(obj)), (3 + 3 + 8, 0))

    def test_the_inner_shell_sits_one_thickness_behind_the_surface(self):
        obj = strip(1)
        normal_y = obj.data.polygons[0].normal.y
        thicken_openings(obj, open_edges(obj), THICKNESS, 10.0)
        inner = [v.co.y for v in obj.data.vertices if abs(v.co.y) > 1e-6]
        self.assertEqual(len(inner), 4)
        for y in inner:
            self.assertAlmostEqual(y, -normal_y * THICKNESS, places=6)

    def test_only_faces_near_an_opening_get_a_shell(self):
        obj = strip(3)
        left_end = {edge_key((0, 0, 0), (0, 0, 1))}
        thicken_openings(obj, left_end, THICKNESS, 0.9)
        self.assertEqual(len(obj.data.polygons), 3 + 1 + 1)

    def test_a_mesh_without_openings_is_left_alone(self):
        obj = strip(2)
        thicken_openings(obj, set(), THICKNESS, 10.0)
        self.assertEqual(len(obj.data.polygons), 2)


OFFSET = 0.004


def raised_strip(count, bottom):
    obj = strip(count)
    for vertex in obj.data.vertices:
        vertex.co.z += bottom
    return obj


def consistently_wound(obj):
    directions = {}
    for face in obj.data.polygons:
        loop = list(face.vertices)
        for a, b in zip(loop, loop[1:] + loop[:1]):
            directions.setdefault(frozenset((a, b)), []).append((a, b))
    return all(len(uses) == 1 or uses[0] != uses[1] for uses in directions.values())


class AddLipTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.outer = raised_strip(3, 1.0)
        self.normal_y = self.outer.data.polygons[0].normal.y
        inner = raised_strip(3, 0.0)
        self.seam = seam_edges(self.outer, inner)
        add_lip(self.outer, self.seam, OFFSET, 0.5)

    def test_a_rim_strip_joins_the_seam(self):
        self.assertEqual(len(self.outer.data.polygons), 3 + 3)
        self.assertEqual(len(self.seam), 3)
        self.assertTrue(self.seam <= open_edges(self.outer))
        self.assertTrue(consistently_wound(self.outer))

    def test_the_edge_stands_out_and_the_far_side_stays(self):
        lifted = [v.co.y for v in self.outer.data.vertices if abs(v.co.z - 1.0) < 1e-6 and abs(v.co.y) > 1e-6]
        far = [v.co.y for v in self.outer.data.vertices if abs(v.co.z - 2.0) < 1e-6]
        self.assertEqual(len(lifted), 2)
        for y in lifted:
            self.assertAlmostEqual(y, self.normal_y * OFFSET, places=6)
        self.assertEqual(far, [0.0] * 4)


def split_strip(count):
    obj = strip(count)
    edit = bmesh.new()
    edit.from_mesh(obj.data)
    middle = [edge for edge in edit.edges if all(abs(v.co.x - 1) < 1e-6 for v in edge.verts)]
    bmesh.ops.split_edges(edit, edges=middle)
    edit.to_mesh(obj.data)
    edit.free()
    return obj


class UvSplitTest(unittest.TestCase):
    def test_an_edge_split_for_uvs_is_not_an_opening(self):
        reset_scene()
        self.assertEqual(len(open_edges(split_strip(2))), 6)


def folded_split_strip():
    obj = split_strip(2)
    for vertex in obj.data.vertices:
        if vertex.co.x > 1.5:
            vertex.co.y = 1.0
    for vertex in obj.data.vertices:
        vertex.co.z += 1.0
    return obj


class SharedNormalTest(unittest.TestCase):
    def test_vertices_split_for_uvs_move_together(self):
        reset_scene()
        outer = folded_split_strip()
        inner = raised_strip(2, 0.0)
        for vertex in inner.data.vertices:
            if vertex.co.x > 1.5:
                vertex.co.y = 1.0
        add_lip(outer, seam_edges(outer, inner), OFFSET, 2.0)
        middle = {tuple(round(c, 6) for c in v.co) for v in outer.data.vertices if abs(v.co.x - 1) < 1e-2 and abs(v.co.z - 1.0) < 1e-6 and abs(v.co.y) > 1e-6}
        self.assertEqual(len(middle), 1)


class CollapsedEdgeTest(unittest.TestCase):
    def test_a_zero_length_edge_is_not_an_opening(self):
        reset_scene()
        obj = strip(2)
        obj.data.vertices[2].co = obj.data.vertices[1].co
        self.assertTrue(all(len(key) == 2 for key in open_edges(obj)))


class PinnedSeamTest(unittest.TestCase):
    def test_vertices_on_the_outer_parts_other_seams_stay_put(self):
        reset_scene()
        outer = raised_strip(3, 1.0)
        inner = raised_strip(3, 0.0)
        add_lip(outer, seam_edges(outer, inner), OFFSET, 2.0)
        sides = [round(v.co.y, 6) for v in outer.data.vertices if v.co.x in (0.0, 3.0) or v.co.z == 2.0]
        self.assertEqual(sides, [0.0] * len(sides))
