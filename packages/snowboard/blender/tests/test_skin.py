import unittest

import bmesh
import bpy
from mathutils import Matrix, Vector

from common.scene import reset_scene
from meshy_rider.skin import SkinningFailed, reskin

BONES = {
    'mixamorig:Hips': (None, (0, 0, 0.9), (0, 0, 1.0)),
    'mixamorig:Spine': ('mixamorig:Hips', (0, 0, 1.0), (0, 0, 1.15)),
    'mixamorig:Spine1': ('mixamorig:Spine', (0, 0, 1.15), (0, 0, 1.3)),
    'mixamorig:Neck': ('mixamorig:Spine1', (0, 0, 1.3), (0, 0, 1.4)),
    'mixamorig:HeadTop_End': ('mixamorig:Neck', (0, 0, 1.4), (0, 0, 1.5)),
    'mixamorig:LeftArm': ('mixamorig:Spine1', (0.17, 0, 1.3), (0.5, 0, 1.0)),
    'headfront': ('mixamorig:Neck', (0, -0.2, 1.4), (0, -0.25, 1.4)),
}
SPINE_CHAIN = {'mixamorig:Spine', 'mixamorig:Spine1'}
TORSO = {'radius': 0.15, 'bottom': 0.9, 'top': 1.4}


def build_rig():
    data = bpy.data.armatures.new('Armature')
    rig = bpy.data.objects.new('Armature', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, head, tail) in BONES.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def torso_with_seam(rig):
    bm = bmesh.new()
    height = TORSO['top'] - TORSO['bottom']
    middle = Matrix.Translation((0, 0, (TORSO['top'] + TORSO['bottom']) / 2))
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        segments=24,
        radius1=TORSO['radius'],
        radius2=TORSO['radius'],
        depth=height,
        matrix=middle,
    )
    bmesh.ops.subdivide_edges(
        bm,
        edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > height / 2],
        cuts=9,
    )
    seam = [e for e in bm.edges if all(v.co.x > 0.14 and abs(v.co.y) < 0.02 for v in e.verts)]
    bmesh.ops.split_edges(bm, edges=seam)
    mesh = bpy.data.meshes.new('body')
    bm.to_mesh(mesh)
    bm.free()
    body = bpy.data.objects.new('body', mesh)
    bpy.context.scene.collection.objects.link(body)
    body.vertex_groups.new(name='mixamorig:LeftArm').add(range(len(mesh.vertices)), 1.0, 'REPLACE')
    body.parent = rig
    body.modifiers.new('Armature', 'ARMATURE').object = rig
    return body


def weights(body):
    names = {group.index: group.name for group in body.vertex_groups}
    return [{names[g.group]: g.weight for g in v.groups if g.weight > 0} for v in body.data.vertices]


class ReskinTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_rig()
        self.body = torso_with_seam(self.rig)

    def test_the_torso_follows_the_spine_instead_of_the_arm(self):
        reskin(self.rig, self.body)
        for vertex, weight in zip(self.body.data.vertices, weights(self.body)):
            point = self.body.matrix_world @ vertex.co
            if 1.0 < point.z < 1.25 and point.x < 0:
                self.assertIn(max(weight, key=weight.get), SPINE_CHAIN, point)
                self.assertLess(weight.get('mixamorig:LeftArm', 0.0), 0.05, point)

    def test_weights_do_not_depend_on_the_pose_the_rig_is_left_in(self):
        reskin(self.rig, self.body)
        rest = weights(self.body)
        self.body.vertex_groups.clear()
        self.body.vertex_groups.new(name='mixamorig:LeftArm').add(
            range(len(self.body.data.vertices)), 1.0, 'REPLACE'
        )
        arm = self.rig.pose.bones['mixamorig:LeftArm']
        arm.rotation_mode = 'XYZ'
        arm.rotation_euler = (0.0, 0.0, 1.2)
        self.rig.pose.bones['mixamorig:Hips'].location = (0.2, 0.0, 0.1)
        bpy.context.view_layer.update()
        reskin(self.rig, self.body)
        for posed, still in zip(weights(self.body), rest):
            self.assertEqual(posed.keys(), still.keys())
            for name, value in still.items():
                self.assertAlmostEqual(posed[name], value, places=4)
        self.assertEqual(self.rig.data.pose_position, 'POSE')

    def test_every_vertex_is_fully_weighted_and_tip_bones_take_nothing(self):
        reskin(self.rig, self.body)
        for weight in weights(self.body):
            self.assertAlmostEqual(sum(weight.values()), 1.0, places=3)
            self.assertNotIn('mixamorig:HeadTop_End', weight)
        self.assertFalse(self.rig.data.bones['mixamorig:HeadTop_End'].use_deform)

    def test_keeps_the_face_marker_as_a_joint_that_moves_nothing(self):
        reskin(self.rig, self.body)
        self.assertTrue(self.rig.data.bones['headfront'].use_deform)
        for weight in weights(self.body):
            self.assertNotIn('headfront', weight)

    def test_keeps_the_mesh_and_its_seams_as_they_were(self):
        before = [Vector(v.co) for v in self.body.data.vertices]
        reskin(self.rig, self.body)
        self.assertEqual([Vector(v.co) for v in self.body.data.vertices], before)

    def test_refuses_to_leave_vertices_unweighted(self):
        for bone in self.rig.data.bones:
            bone.use_deform = False
        with self.assertRaises(SkinningFailed):
            reskin(self.rig, self.body)


if __name__ == '__main__':
    unittest.main()
