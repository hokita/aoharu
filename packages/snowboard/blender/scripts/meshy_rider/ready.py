import math

import bpy
from mathutils import Quaternion

from .clips import add_clip
from .feet import FRONT, REAR, frames, pin_feet, pose_bone, riding_hip_height, use_action
from .posture import BoardFrame, chest_forward, face, point_bone, signed_angle, turn, two_bone

READY = 'ready'
READY_KNEE = math.radians(155)
HIP_BOB = 0.004
CHEST_BREATH = math.radians(1.5)
GAZE_LIFT = 0.05
NECK_SHARE = 0.4
ARM_REACH = 0.94
ARM_OUT = 0.12
ARM_FORWARD = 0.12
ELBOW_BACK = 0.2
ELBOW_OUT = 0.1


def hold_middle(action):
    middle = sum(action.frame_range) / 2
    for curve in action.layers[0].strips[0].channelbags[0].fcurves:
        held = curve.evaluate(middle)
        for key in curve.keyframe_points:
            key.co.y = held
            key.handle_left.y = held
            key.handle_right.y = held
        curve.update()


def breath(progress):
    return (1 - math.cos(2 * math.pi * progress)) / 2


def square_up(rig, board, frame):
    line = pose_bone(rig, f'{FRONT}Arm').head - pose_bone(rig, f'{REAR}Arm').head
    line -= board.up * line.dot(board.up)
    chest_bone = pose_bone(rig, f'{FRONT}Shoulder').parent
    turn(chest_bone, Quaternion(board.up, signed_angle(line, board.along, board.up)), frame)
    return chest_bone


def breathe(chest_bone, board, chest, progress, frame):
    axis = board.up.cross(chest).normalized()
    turn(chest_bone, Quaternion(axis, CHEST_BREATH * math.sin(2 * math.pi * progress)), frame)


def look_ahead_of_chest(rig, board, chest, frame):
    target = (chest + board.up * GAZE_LIFT).normalized()
    turn(pose_bone(rig, 'Neck'), Quaternion().slerp(face(rig).rotation_difference(target), NECK_SHARE), frame)
    turn(pose_bone(rig, 'Head'), face(rig).rotation_difference(target), frame)


def hang_arm(rig, board, chest, side, outward, frame):
    arm = pose_bone(rig, f'{side}Arm')
    forearm = pose_bone(rig, f'{side}ForeArm')
    lengths = (arm.length, forearm.length)
    direction = (-board.up + board.along * ARM_OUT * outward + chest * ARM_FORWARD).normalized()
    hint = -chest * ELBOW_BACK + board.along * ELBOW_OUT * outward
    upper, lower = two_bone(arm.head, arm.head + direction * sum(lengths) * ARM_REACH, lengths, hint)
    point_bone(arm, upper, frame)
    point_bone(forearm, lower, frame)


def standing_posture(rig, action):
    use_action(rig, action)
    span = frames(action)
    for frame in span:
        bpy.context.scene.frame_set(frame)
        progress = (frame - span.start) / max(len(span) - 1, 1)
        board = BoardFrame(rig)
        chest_bone = square_up(rig, board, frame)
        chest = chest_forward(rig, board)
        breathe(chest_bone, board, chest, progress, frame)
        look_ahead_of_chest(rig, board, chest, frame)
        for side, outward in ((FRONT, 1), (REAR, -1)):
            hang_arm(rig, board, chest, side, outward, frame)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True


def ready_clip(rig, stance, width):
    ready = stance.copy()
    add_clip(rig, READY, ready)
    hold_middle(ready)
    height = riding_hip_height(rig, width, READY_KNEE)

    def standing(progress):
        hips = height - HIP_BOB * breath(progress)
        return hips, hips

    pin_feet(rig, ready, width, standing)
    standing_posture(rig, ready)
    return ready
