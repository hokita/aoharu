import math
from typing import NamedTuple

import bpy
from mathutils import Matrix, Quaternion, Vector

from .feet import frames, pose_bone, use_action
from .neck_fit import deformation
from .posture import key_rotation, point_bone, two_bone

ELEVATION = math.radians(45)
DEPRESSION = math.radians(10)
PROTRACTION = math.radians(20)
RETRACTION = math.radians(20)
ROLL = math.radians(45)
SIDES = ('Left', 'Right')
INSIDE = math.radians(0.01)


class GirdleAngles(NamedTuple):
    elevation: float
    protraction: float
    roll: float


def rest_direction(clavicle):
    return (clavicle.bone.tail_local - clavicle.bone.head_local).normalized()


def elevation(direction):
    return math.asin(max(-1.0, min(1.0, direction.z)))


def heading(direction, outward):
    return math.atan2(-direction.y, outward * direction.x)


def wrapped(angle):
    return math.atan2(math.sin(angle), math.cos(angle))


def roll_of(rotation, axis):
    return wrapped(2 * math.atan2(Vector((rotation.x, rotation.y, rotation.z)).dot(axis), rotation.w))


def chest_relative(clavicle):
    return (deformation(clavicle.parent).inverted() @ deformation(clavicle)).to_quaternion()


def angles_of(rotation, rest):
    outward = math.copysign(1.0, rest.x)
    direction = rotation @ rest
    return GirdleAngles(
        elevation(direction) - elevation(rest),
        wrapped(heading(direction, outward) - heading(rest, outward)),
        roll_of(rotation, rest),
    )


def girdle_angles(rig, side):
    clavicle = pose_bone(rig, f'{side}Shoulder')
    return angles_of(chest_relative(clavicle), rest_direction(clavicle))


def clamp(value, low, high):
    return max(low, min(high, value))


def limited(angles):
    return GirdleAngles(
        clamp(angles.elevation, -DEPRESSION, ELEVATION),
        clamp(angles.protraction, -RETRACTION, PROTRACTION),
        clamp(angles.roll, -ROLL, ROLL),
    )


def outside(angles, allowed):
    return any(abs(a - b) > INSIDE for a, b in zip(angles, allowed))


def rotation_for(angles, rest):
    outward = math.copysign(1.0, rest.x)
    rise = elevation(rest) + angles.elevation
    turn = heading(rest, outward) + angles.protraction
    direction = Vector((outward * math.cos(rise) * math.cos(turn), -math.cos(rise) * math.sin(turn), math.sin(rise)))
    return rest.rotation_difference(direction) @ Quaternion(rest, angles.roll)


def set_rotation(bone, rotation):
    bone.matrix = Matrix.LocRotScale(bone.head.copy(), rotation, bone.matrix.to_scale())
    bpy.context.view_layer.update()


def limit_side(rig, side, frame):
    clavicle = pose_bone(rig, f'{side}Shoulder')
    rest = rest_direction(clavicle)
    angles = angles_of(chest_relative(clavicle), rest)
    allowed = limited(angles)
    if not outside(angles, allowed):
        return
    arm = pose_bone(rig, f'{side}Arm')
    forearm = pose_bone(rig, f'{side}ForeArm')
    hand = pose_bone(rig, f'{side}Hand')
    shoulder, elbow, wrist = arm.head.copy(), forearm.head.copy(), hand.head.copy()
    hand_rotation = hand.matrix.to_quaternion()
    lengths = ((elbow - shoulder).length, (wrist - elbow).length)
    carried = deformation(clavicle.parent) @ rotation_for(allowed, rest).to_matrix()
    set_rotation(clavicle, (carried @ clavicle.bone.matrix_local.to_3x3()).to_quaternion())
    key_rotation(clavicle, frame)
    upper, lower = two_bone(arm.head, wrist, lengths, elbow - (shoulder + wrist) / 2)
    point_bone(arm, upper, frame)
    point_bone(forearm, lower, frame)
    set_rotation(hand, hand_rotation)
    key_rotation(hand, frame)


def limit_girdle(rig, action):
    use_action(rig, action)
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        for side in SIDES:
            limit_side(rig, side, frame)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
