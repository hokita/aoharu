import math

import bpy

from .clips import add_clip, hold_at
from .feet import FRONT, REAR, frames, pin_feet, pose_bone, use_action
from .grab import ELBOW_HINT, place_arm, rest_pose
from .grind import ARM_REACH, hip_height
from .posture import BoardFrame

WOBBLE_FRAMES = 24
WOBBLE_SINK = 0.06
ARM_SWING = 0.6
ARMS_OUT = {FRONT: (0.85, 0.0, 0.0), REAR: (-0.85, 0.0, 0.0)}
SWING_SIDE = {FRONT: 1, REAR: -1}


def trim(action, length):
    start = action.frame_range[0]
    for curve in action.layers[0].strips[0].channelbags[0].fcurves:
        points = curve.keyframe_points
        for index in range(len(points) - 1, -1, -1):
            if points[index].co.x > start + length:
                points.remove(points[index])
        curve.update()
    action.frame_range = (start, start + length)


def swing(progress):
    return math.sin(2 * math.pi * progress)


def dip(progress):
    return WOBBLE_SINK * (1 - math.cos(2 * math.pi * progress)) / 2


def flail(rig, clip):
    board = BoardFrame(rig)
    span = frames(clip)
    for frame in span:
        progress = (frame - span.start) / max(len(span) - 1, 1)
        bpy.context.scene.frame_set(frame)
        for side, (along, toe, up) in ARMS_OUT.items():
            arm = pose_bone(rig, f'{side}Arm')
            length = arm.length + pose_bone(rig, f'{side}ForeArm').length
            direction = board.vector((along, toe, up + ARM_SWING * SWING_SIDE[side] * swing(progress)))
            target = arm.head + direction.normalized() * length * ARM_REACH
            place_arm(rig, side, target, board.vector(ELBOW_HINT), frame)


def wobble_clip(rig, stance, width):
    clip = stance.copy()
    add_clip(rig, 'wobble', clip)
    first = int(clip.frame_range[0])
    hold_at(clip, first)
    trim(clip, WOBBLE_FRAMES)
    rest_pose(rig)
    use_action(rig, clip)
    bpy.context.scene.frame_set(first)
    height = hip_height(rig)
    pin_feet(rig, clip, width, lambda progress: (height - dip(progress), height - dip(progress)))
    use_action(rig, clip)
    flail(rig, clip)

    bpy.context.scene.frame_set(first)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
    return clip
