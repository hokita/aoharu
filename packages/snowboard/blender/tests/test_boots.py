import unittest

import bpy

from common.scene import reset_scene
from meshy_rider.fixture import build_armature
from meshy_rider.skin import rigid_boots

BELOW_ANKLE = (0.12, -0.05, 0.03)
ABOVE_ANKLE = (0.12, 0.0, 0.2)


def body_with(rig, points, weights):
    mesh = bpy.data.meshes.new('Body')
    mesh.from_pydata(points, [], [])
    body = bpy.data.objects.new('Body', mesh)
    bpy.context.scene.collection.objects.link(body)
    body.parent = rig
    for index, groups in enumerate(weights):
        for name, weight in groups.items():
            group = body.vertex_groups.get(name) or body.vertex_groups.new(name=name)
            group.add([index], weight, 'REPLACE')
    return body


def weights_of(body, index):
    names = {group.index: group.name for group in body.vertex_groups}
    return {names[g.group]: round(g.weight, 3) for g in body.data.vertices[index].groups if g.weight > 0}


class RigidBootsTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_armature()

    def test_a_boot_below_the_ankle_follows_its_foot_alone(self):
        body = body_with(self.rig, [BELOW_ANKLE], [{'LeftFoot': 0.6, 'LeftLeg': 0.4}])
        rigid_boots(self.rig, body)
        self.assertEqual(weights_of(body, 0), {'LeftFoot': 1.0})

    def test_leaves_the_trouser_cuff_above_the_ankle_alone(self):
        body = body_with(self.rig, [ABOVE_ANKLE], [{'LeftFoot': 0.6, 'LeftLeg': 0.4}])
        rigid_boots(self.rig, body)
        self.assertEqual(weights_of(body, 0), {'LeftFoot': 0.6, 'LeftLeg': 0.4})

    def test_leaves_shin_weighted_points_alone(self):
        body = body_with(self.rig, [BELOW_ANKLE], [{'LeftFoot': 0.3, 'LeftLeg': 0.7}])
        rigid_boots(self.rig, body)
        self.assertEqual(weights_of(body, 0), {'LeftFoot': 0.3, 'LeftLeg': 0.7})
