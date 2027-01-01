from typing import NamedTuple

import bpy
from mathutils import Matrix, Quaternion, Vector

from .feet import pose_bone
from .posture import key_rotation, point_bone, two_bone


class HeldHand(NamedTuple):
    side: str
    elbow_side: Vector
    wrist: Vector
    rotation: Quaternion
    lengths: tuple


def set_rotation(bone, rotation):
    bone.matrix = Matrix.LocRotScale(bone.head.copy(), rotation, bone.matrix.to_scale())
    bpy.context.view_layer.update()


def hold_hand(rig, side):
    shoulder = pose_bone(rig, f'{side}Arm').head.copy()
    elbow = pose_bone(rig, f'{side}ForeArm').head.copy()
    hand = pose_bone(rig, f'{side}Hand')
    wrist = hand.head.copy()
    lengths = ((elbow - shoulder).length, (wrist - elbow).length)
    return HeldHand(side, elbow - (shoulder + wrist) / 2, wrist, hand.matrix.to_quaternion(), lengths)


def place_hand(rig, held, frame):
    arm = pose_bone(rig, f'{held.side}Arm')
    upper, lower = two_bone(arm.head, held.wrist, held.lengths, held.elbow_side)
    point_bone(arm, upper, frame)
    point_bone(pose_bone(rig, f'{held.side}ForeArm'), lower, frame)
    hand = pose_bone(rig, f'{held.side}Hand')
    set_rotation(hand, held.rotation)
    key_rotation(hand, frame)
