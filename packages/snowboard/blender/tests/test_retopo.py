import math
import unittest

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from common.scene import reset_scene
from dome import open_dome
from meshy_rider.retopo import quad_retopo, relax_boundary, snap_to_surface

RADIUS = 0.2
QUADS = 600


def open_sphere(name, segments):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=segments // 2, radius=RADIUS, matrix=Matrix.Identity(4))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > RADIUS * 0.6], context='FACES')
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def boundary_length(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    length = sum(e.calc_length() for e in bm.edges if e.is_boundary)
    bm.free()
    return length


class QuadRetopo(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_turns_a_dense_open_surface_into_quads_near_the_target_count(self):
        obj = open_dome('cloth', RADIUS, RADIUS * 0.6)
        quad_retopo(obj, QUADS, smoothing=2)
        sides = [len(p.vertices) for p in obj.data.polygons]
        self.assertTrue(all(n == 4 for n in sides))
        self.assertGreater(len(sides), QUADS * 0.6)
        self.assertLess(len(sides), QUADS * 1.4)

    def test_the_same_surface_remeshes_the_same_way_twice(self):
        results = []
        for _ in range(3):
            reset_scene()
            obj = open_dome('cloth', RADIUS, RADIUS * 0.6)
            quad_retopo(obj, QUADS, smoothing=2)
            results.append([tuple(v.co) for v in obj.data.vertices])
        self.assertEqual(results[0], results[1])
        self.assertEqual(results[0], results[2])

    def test_keeps_the_result_on_the_original_surface(self):
        obj = open_dome('cloth', RADIUS, RADIUS * 0.6)
        quad_retopo(obj, QUADS, smoothing=2)
        worst = max(abs((obj.matrix_world @ v.co).length - RADIUS) for v in obj.data.vertices)
        self.assertLess(worst, RADIUS * 0.03)


def facing_plane(name, x, facing):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=2, y_segments=2, size=0.2)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90 * facing), 4, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, 0, 0))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


class SnapToSurface(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def merged(self, *objects):
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.join()
        return objects[0]

    def test_a_vertex_snaps_to_the_surface_facing_its_way_across_a_narrow_gap(self):
        torso_side = facing_plane('torso', 0.0, 1)
        sleeve_inner = facing_plane('sleeve', 0.01, -1)
        reference = self.merged(torso_side, sleeve_inner)
        retopo = facing_plane('retopo', 0.007, 1)
        snap_to_surface(retopo, reference, reach=0.03)
        xs = [(retopo.matrix_world @ v.co).x for v in retopo.data.vertices]
        self.assertTrue(all(abs(x) < 1e-4 for x in xs), xs)

    def test_a_vertex_with_no_surface_facing_its_way_takes_the_nearest_one(self):
        reference = facing_plane('torso', 0.0, -1)
        retopo = facing_plane('retopo', 0.005, 1)
        snap_to_surface(retopo, reference, reach=0.03)
        xs = [(retopo.matrix_world @ v.co).x for v in retopo.data.vertices]
        self.assertTrue(all(abs(x) < 1e-4 for x in xs), xs)


class RelaxBoundary(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_straightens_a_zigzag_edge_and_keeps_it_on_the_surface(self):
        obj = open_sphere('cloth', segments=48)
        reference = obj.copy()
        reference.data = obj.data.copy()
        bpy.context.scene.collection.objects.link(reference)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        rim = sorted((v for v in bm.verts if v.is_boundary), key=lambda v: v.co.xy.angle_signed(Vector((1, 0))))
        for index, vert in enumerate(rim):
            if index % 2:
                vert.co.z -= 0.01
                vert.co.xy *= ((RADIUS ** 2 - vert.co.z ** 2) ** 0.5) / vert.co.xy.length
        bm.to_mesh(obj.data)
        bm.free()
        before = boundary_length(obj)
        relax_boundary(obj, reference, steps=6)
        self.assertLess(boundary_length(obj), before * 0.95)
        tree = BVHTree.FromObject(reference, bpy.context.evaluated_depsgraph_get())
        for vert in obj.data.vertices:
            self.assertLess(tree.find_nearest(vert.co)[3], 1e-3)


if __name__ == '__main__':
    unittest.main()
