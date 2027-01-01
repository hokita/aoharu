import pathlib
import unittest

import bpy
from mathutils import Vector

from common.scene import reset_scene
from meshy_rider.build import UNPINNED
from meshy_rider.feet import frames, use_action
from meshy_rider.neck_fit import armature_points, chain_bone, deformation, depth_span

MODELS = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'models' / 'meshy'
FRAME_STEP = 6
HEAD_SHARES = (0.3, 0.55)
HEAD_LEAD = 0.03
NECK_REACH = 0.04
REST_FORWARD = Vector((0.0, -1.0, 0.0))


def carried(bone, point):
    return bone.matrix @ (bone.bone.matrix_local.inverted() @ point)


def head_offsets(rig, head):
    bones = {bone.name.split(':')[-1]: bone for bone in rig.pose.bones}
    chest = bones['Neck'].parent
    forward = deformation(chest) @ REST_FORWARD
    rest_shoulders = (bones['LeftArm'].bone.head_local + bones['RightArm'].bone.head_local) / 2
    shoulders = carried(chest, rest_shoulders)
    evaluated = head.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    to_rig = rig.matrix_world.inverted() @ head.matrix_world
    centre = sum((to_rig @ vertex.co for vertex in mesh.vertices), Vector()) / len(mesh.vertices)
    evaluated.to_mesh_clear()
    return (centre - shoulders).dot(forward), (bones['Neck'].head - shoulders).dot(forward)


def share_of_depth(points, head):
    back, front = depth_span(points, head.z)
    return (-head.y - back) / (front - back)


class ShippedNeckJointTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        reset_scene()
        bpy.ops.import_scene.gltf(filepath=str(MODELS / 'rider.glb'))
        cls.rig = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
        cls.head = bpy.data.objects['head']
        cls.rig.animation_data.action = None
        for bone in cls.rig.pose.bones:
            bone.matrix_basis.identity()
        bpy.context.view_layer.update()
        cls.rest = head_offsets(cls.rig, cls.head)
        cls.clips = {}
        for action in sorted(bpy.data.actions, key=lambda action: action.name):
            use_action(cls.rig, action)
            found = []
            for frame in frames(action)[::FRAME_STEP]:
                bpy.context.scene.frame_set(frame)
                found.append((head_offsets(cls.rig, cls.head), frame))
            cls.clips[action.name] = found
        cls.rig.animation_data.action = None
        cls.rig.animation_data.use_nla = True

    def test_the_head_joint_sits_at_the_base_of_the_skull(self):
        share = share_of_depth(armature_points(self.rig, self.head), chain_bone(self.rig, 'Head').head_local)
        self.assertTrue(HEAD_SHARES[0] <= share <= HEAD_SHARES[1], f'the Head joint sits at {share:.2f} of the head depth')

    def test_the_neck_base_sits_between_the_shoulders_at_rest(self):
        self.assertLess(abs(self.rest[1]), NECK_REACH, f'the neck base is {self.rest[1] * 100:+.1f} cm from the shoulder line')

    def test_no_riding_clip_pushes_the_head_forward_of_its_rest_place(self):
        for clip, found in self.clips.items():
            if clip in UNPINNED:
                continue
            (lead, _), frame = max(found, key=lambda item: item[0][0])
            with self.subTest(clip=clip):
                self.assertLess(lead - self.rest[0], HEAD_LEAD, f'{clip} frame {frame}: the head is {(lead - self.rest[0]) * 100:.1f} cm further forward than at rest')
