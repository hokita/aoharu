import unittest

import bmesh
import bpy
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.fixture import build_armature
from meshy_rider.head_skin import rigid_head


def strands(points):
    bm = bmesh.new()
    for x, y, z in points:
        bmesh.ops.create_cube(bm, size=0.004, matrix=Matrix.Translation((x, y, z)))
    mesh = bpy.data.meshes.new('head')
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new('head', mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def weights_at(obj, cube):
    vert = obj.data.vertices[cube * 8]
    return {obj.vertex_groups[g.group].name: round(g.weight, 3) for g in vert.groups if g.weight > 0}


class RigidHeadTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_armature()

    def test_loose_hair_strands_follow_the_head_bone_alone(self):
        head = strands([(0.1, 0.05, 1.60), (-0.12, 0.1, 1.44)])
        rigid_head(self.rig, head)
        self.assertEqual(weights_at(head, 0), {'Head': 1.0})
        self.assertEqual(weights_at(head, 1), {'Head': 1.0})

    def test_the_neck_below_the_head_joint_blends_into_the_neck_bone(self):
        head = strands([(0.0, 0.0, 1.37), (0.0, 0.0, 1.30)])
        rigid_head(self.rig, head)
        blended = weights_at(head, 0)
        self.assertAlmostEqual(blended['Head'] + blended['Neck'], 1.0, places=3)
        self.assertGreater(blended['Neck'], 0.2)
        self.assertEqual(weights_at(head, 1), {'Neck': 1.0})

    def test_every_vertex_is_weighted(self):
        head = strands([(0.0, 0.0, z / 100) for z in range(125, 170, 3)])
        rigid_head(self.rig, head)
        self.assertTrue(all(v.groups for v in head.data.vertices))

    def test_hair_hanging_below_the_head_joint_follows_the_head_alone(self):
        head = strands([(0.0, 0.0, 1.37), (0.1, 0.05, 1.37)])
        neck_skin = set(range(8))
        rigid_head(self.rig, head, neck_skin)
        self.assertIn('Neck', weights_at(head, 0))
        self.assertEqual(weights_at(head, 1), {'Head': 1.0})
