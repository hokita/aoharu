import math
from typing import NamedTuple

import bpy
from mathutils import Quaternion, Vector

from .feet import frames, use_action
from .hands import hold_hand, place_hand, set_rotation
from .neck_fit import chain_bone, deformation
from .posture import key_rotation, turn

YAW = math.radians(55)
SIDE_BEND = math.radians(30)
EXTENSION = math.radians(55)
FLEXION = math.radians(50)
UP = Vector((0.0, 0.0, 1.0))
FORWARD = Vector((0.0, -1.0, 0.0))
SIDEWAYS = Vector((1.0, 0.0, 0.0))
INSIDE = math.radians(0.01)
HAND_SIDES = ('Left', 'Right')


class NeckAngles(NamedTuple):
    yaw: float
    nod: float
    side: float


def wrapped(angle):
    return math.atan2(math.sin(angle), math.cos(angle))


def split(rotation):
    yaw = wrapped(2 * math.atan2(Vector((rotation.x, rotation.y, rotation.z)).dot(UP), rotation.w))
    top = (rotation @ Quaternion(UP, yaw).inverted()) @ UP
    return NeckAngles(yaw, math.atan2(top.dot(FORWARD), top.z), math.atan2(top.dot(SIDEWAYS), top.z))


def joined(angles):
    top = Vector((math.tan(angles.side), -math.tan(angles.nod), 1.0)).normalized()
    return UP.rotation_difference(top) @ Quaternion(UP, angles.yaw)


def head_and_chest(rig):
    head = rig.pose.bones[chain_bone(rig, 'Head').name]
    return head, rig.pose.bones[chain_bone(rig, 'Neck').name].parent


def neck_angles(rig):
    head, chest = head_and_chest(rig)
    return relative(chest, deformation(head))


def limited(angles):
    return NeckAngles(
        max(-YAW, min(YAW, angles.yaw)),
        max(-EXTENSION, min(FLEXION, angles.nod)),
        max(-SIDE_BEND, min(SIDE_BEND, angles.side)),
    )


def spine_bones(chest):
    chain = []
    bone = chest
    while bone is not None and bone.name.split(':')[-1].startswith('Spine'):
        chain.insert(0, bone)
        bone = bone.parent
    return chain


def turn_chest(rig, chest, angle, frame):
    held = [hold_hand(rig, side) for side in HAND_SIDES]
    axis = (deformation(chest) @ UP).normalized()
    chain = spine_bones(chest)
    for bone in chain:
        turn(bone, Quaternion(axis, angle / len(chain)), frame)
    for hand in held:
        place_hand(rig, hand, frame)


def relative(chest, head_deformation):
    return split((deformation(chest).inverted() @ head_deformation).to_quaternion())


def within(angles, allowed):
    return all(abs(a - b) <= INSIDE for a, b in zip(angles, allowed))


def limit_frame(rig, frame):
    head, chest = head_and_chest(rig)
    look = deformation(head)
    angles = relative(chest, look)
    allowed = limited(angles)
    if within(angles, allowed):
        return
    if abs(angles.yaw - allowed.yaw) > INSIDE:
        turn_chest(rig, chest, angles.yaw - allowed.yaw, frame)
        allowed = limited(relative(chest, look))
    carried = deformation(chest) @ joined(allowed).to_matrix()
    set_rotation(head, (carried @ head.bone.matrix_local.to_3x3()).to_quaternion())
    key_rotation(head, frame)


def limit_neck(rig, action):
    use_action(rig, action)
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        limit_frame(rig, frame)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
