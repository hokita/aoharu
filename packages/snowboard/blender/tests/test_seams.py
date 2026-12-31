import math
import unittest

import bmesh
import bpy
from mathutils import Vector

from common.scene import reset_scene
from meshy_rider.seams import join_seams
from test_stretch import bending_rig

SEGMENTS = 16
RINGS = 10
RADIUS = 0.1
BLEND_LOW, BLEND_HIGH = 0.3, 0.7
SAME_DIRECTION = math.cos(math.radians(1))


def ring_point(segment, ring):
    angle = 2 * math.pi * segment / SEGMENTS
    return Vector((RADIUS * math.cos(angle), RADIUS * math.sin(angle), ring / RINGS))


def half_tube(bm, first, last):
    rows = [[bm.verts.new(ring_point(s, r)) for s in range(first, last + 1)] for r in range(RINGS + 1)]
    for r in range(RINGS):
        for s in range(last - first):
            bm.faces.new((rows[r][s], rows[r][s + 1], rows[r + 1][s + 1], rows[r + 1][s]))


def upper_share(z):
    return min(max((z - BLEND_LOW) / (BLEND_HIGH - BLEND_LOW), 0.0), 1.0)


def smooth_blend(vert):
    return upper_share(vert.co.z)


def split_tube(rig, upper_weight=smooth_blend):
    bm = bmesh.new()
    half_tube(bm, 0, SEGMENTS // 2)
    half_tube(bm, SEGMENTS // 2, SEGMENTS)
    mesh = bpy.data.meshes.new('tube')
    bm.to_mesh(mesh)
    bm.free()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    mesh.normals_split_custom_set_from_vertices([Vector((v.co.x, v.co.y, 0)).normalized() for v in mesh.vertices])
    tube = bpy.data.objects.new('tube', mesh)
    bpy.context.scene.collection.objects.link(tube)
    lower = tube.vertex_groups.new(name='mixamorig:Hips')
    upper = tube.vertex_groups.new(name='mixamorig:LeftUpLeg')
    for vert in mesh.vertices:
        share = upper_weight(vert)
        upper.add([vert.index], share, 'REPLACE')
        lower.add([vert.index], 1 - share, 'REPLACE')
    tube.parent = rig
    tube.modifiers.new('Armature', 'ARMATURE').object = rig
    return tube


def bend(rig, angle):
    bone = rig.pose.bones['mixamorig:LeftUpLeg']
    bone.rotation_mode = 'XYZ'
    bone.rotation_euler = (0, angle, 0)
    bpy.context.view_layer.update()


def posed_corners(obj):
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    corners = [(mesh.vertices[loop.vertex_index].co.copy(), Vector(normal.vector)) for loop, normal in zip(mesh.loops, mesh.corner_normals)]
    evaluated.to_mesh_clear()
    return corners


def worst_agreement_at_shared_spots(corners):
    worst = 1.0
    for point, normal in corners:
        for other_point, other_normal in corners:
            if (point - other_point).length < 1e-6:
                worst = min(worst, normal.dot(other_normal))
    return worst


def weights(obj, index):
    return {obj.vertex_groups[g.group].name: round(g.weight, 6) for g in obj.data.vertices[index].groups}


class JoinSeams(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = bending_rig()

    def test_coincident_vertices_with_the_same_weights_become_one(self):
        tube = split_tube(self.rig)
        before = len(tube.data.vertices)
        join_seams(tube)
        self.assertEqual(len(tube.data.vertices), before - 2 * (RINGS + 1))

    def test_a_bent_seam_shades_as_one_surface(self):
        tube = split_tube(self.rig)
        join_seams(tube)
        bend(self.rig, math.radians(80))
        self.assertGreater(worst_agreement_at_shared_spots(posed_corners(tube)), SAME_DIRECTION)

    def test_rest_normals_are_the_stored_ones(self):
        tube = split_tube(self.rig)
        join_seams(tube)
        for loop, normal in zip(tube.data.loops, tube.data.corner_normals):
            co = tube.data.vertices[loop.vertex_index].co
            self.assertGreater(Vector(normal.vector).dot(Vector((co.x, co.y, 0)).normalized()), SAME_DIRECTION)

    def test_weights_survive_the_join(self):
        tube = split_tube(self.rig)
        join_seams(tube)
        for vert in tube.data.vertices:
            share = round(upper_share(vert.co.z), 6)
            self.assertEqual(weights(tube, vert.index), {'mixamorig:Hips': round(1 - share, 6), 'mixamorig:LeftUpLeg': share})

    def test_coincident_vertices_with_different_weights_stay_apart(self):
        def torn(vert):
            return upper_share(vert.co.z) if vert.index < (SEGMENTS // 2 + 1) * (RINGS + 1) else 1.0

        tube = split_tube(self.rig, torn)
        before = len(tube.data.vertices)
        join_seams(tube)
        joined = before - len(tube.data.vertices)
        self.assertEqual(joined, sum(1 for r in range(RINGS + 1) for _ in range(2) if upper_share(r / RINGS) == 1.0))

    def test_vertices_a_millimetre_apart_stay_apart(self):
        tube = split_tube(self.rig)
        seam = [v for v in tube.data.vertices if v.index >= (SEGMENTS // 2 + 1) * (RINGS + 1) and abs(v.co.y) < 1e-6]
        for vert in seam:
            vert.co.x += 0.001 if vert.co.x > 0 else -0.001
        before = len(tube.data.vertices)
        join_seams(tube)
        self.assertEqual(len(tube.data.vertices), before)


if __name__ == '__main__':
    unittest.main()
