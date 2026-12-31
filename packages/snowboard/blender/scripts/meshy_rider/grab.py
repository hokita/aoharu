import math
from dataclasses import dataclass

import bpy
from mathutils import Matrix, Quaternion

from .clips import add_clip, hold_at, two_frame_hold
from .feet import FRONT, NOSE as NOSE_END, REAR, TAIL, Lean, pin_feet, pose_bone, use_action
from .posture import BoardFrame, face, point_bone, turn, two_bone
from .soles import MEAN_BINDING_HEIGHT

EDGE = 0.13
NOSE = 0.55
GRIP_ABOVE_BOARD = 0.065
GRIP_HEIGHT = GRIP_ABOVE_BOARD - MEAN_BINDING_HEIGHT
REACH = 0.97
MAX_BEND = math.radians(80)
BEND_STEPS = 40
SPINE_NAMES = ('Spine', 'Spine1', 'Spine2')
FREE_ARM = (0.7, 0.45, 0.1)
FREE_REACH = 0.9
ELBOW_HINT = (0.0, 0.0, -1.0)
HEAD_SHARE = 0.5
END_LEAN = math.radians(20)


@dataclass(frozen=True)
class Grab:
    hand: str
    spot: tuple
    lean: Lean | None = None


GRABS = {
    'grab_indy': Grab(REAR, (0.0, EDGE, GRIP_HEIGHT)),
    'grab_melon': Grab(FRONT, (0.0, -EDGE, GRIP_HEIGHT)),
    'grab_nose': Grab(FRONT, (NOSE, 0.0, GRIP_HEIGHT), Lean(NOSE_END, END_LEAN)),
    'grab_tail': Grab(REAR, (-NOSE, 0.0, GRIP_HEIGHT), Lean(TAIL, END_LEAN)),
}


def spine_chain(rig):
    return [pose_bone(rig, name) for name in SPINE_NAMES if any(bone.name.endswith(name) for bone in rig.pose.bones)]


def board_point(rig, board, offset):
    middle = (pose_bone(rig, f'{FRONT}Foot').head + pose_bone(rig, f'{REAR}Foot').head) / 2
    return middle + board.vector(offset)


def bend_needed(pivot, shoulder, spot, axis, reach):
    for step in range(BEND_STEPS + 1):
        angle = MAX_BEND * step / BEND_STEPS
        moved = Quaternion(axis, angle) @ (shoulder - pivot) + pivot
        if (moved - spot).length <= reach:
            return angle
    return MAX_BEND


def bend_spine(rig, chain, shoulder, spot, reach, frame):
    pivot = chain[0].head.copy()
    axis = (shoulder - pivot).cross(spot - pivot)
    if axis.length == 0:
        return
    axis.normalize()
    angle = bend_needed(pivot, shoulder, spot, axis, reach)
    for bone in chain:
        turn(bone, Quaternion(axis, angle / len(chain)), frame)


def place_arm(rig, side, target, hint, frame):
    arm = pose_bone(rig, f'{side}Arm')
    forearm = pose_bone(rig, f'{side}ForeArm')
    upper, lower = two_bone(arm.head, target, (arm.length, forearm.length), hint)
    point_bone(arm, upper, frame)
    point_bone(forearm, lower, frame)


def free_arm_target(board, grab, side):
    arm_along, arm_toe, arm_up = FREE_ARM
    toward = 1 if side == FRONT else -1
    away = -1 if grab.spot[1] > 0 else 1
    return board.vector((arm_along * toward, arm_toe * away, arm_up)).normalized()


def look_at(rig, spot, frame):
    head = pose_bone(rig, 'Head')
    target = (spot - head.head).normalized()
    turn(head, Quaternion().slerp(face(rig).rotation_difference(target), HEAD_SHARE), frame)


def grab_pose(rig, grab, frame):
    board = BoardFrame(rig)
    spot = board_point(rig, board, grab.spot)
    arm = pose_bone(rig, f'{grab.hand}Arm')
    forearm = pose_bone(rig, f'{grab.hand}ForeArm')
    reach = (arm.length + forearm.length) * REACH
    bend_spine(rig, spine_chain(rig), arm.head.copy(), spot, reach, frame)
    place_arm(rig, grab.hand, spot, board.vector(ELBOW_HINT), frame)
    free = REAR if grab.hand == FRONT else FRONT
    free_arm = pose_bone(rig, f'{free}Arm')
    free_length = free_arm.length + pose_bone(rig, f'{free}ForeArm').length
    target = free_arm.head + free_arm_target(board, grab, free) * free_length * FREE_REACH
    place_arm(rig, free, target, board.vector(ELBOW_HINT), frame)
    look_at(rig, spot, frame)


def rest_pose(rig):
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)


def keep_height(progress):
    return -math.inf, math.inf


def grab_clip(rig, jump, name, grab, width):
    clip = jump.copy()
    add_clip(rig, name, clip)
    last = int(clip.frame_range[1])
    hold_at(clip, last)
    rest_pose(rig)
    if grab.lean:
        pin_feet(rig, clip, width, keep_height, grab.lean)
    use_action(rig, clip)
    bpy.context.scene.frame_set(last)
    grab_pose(rig, grab, last)
    hold_at(clip, last)
    two_frame_hold(clip)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
    return clip
