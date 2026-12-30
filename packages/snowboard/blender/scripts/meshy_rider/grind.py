import bpy
from mathutils import Vector

from .clips import add_clip, hold_at, two_frame_hold
from .feet import FRONT, REAR, pin_feet, pose_bone, use_action
from .grab import ELBOW_HINT, place_arm, rest_pose
from .posture import BoardFrame

SINK = 0.07
ARM_REACH = 0.95
ARMS_OUT = {FRONT: (0.85, 0.0, -0.15), REAR: (-0.85, 0.0, -0.15)}


def hip_height(rig):
    feet = sum((rig.matrix_world @ pose_bone(rig, f'{side}Foot').head for side in (FRONT, REAR)), Vector()) / 2
    return (rig.matrix_world @ pose_bone(rig, 'Hips').head).z - feet.z


def arms_out(rig, frame):
    board = BoardFrame(rig)
    for side, direction in ARMS_OUT.items():
        arm = pose_bone(rig, f'{side}Arm')
        length = arm.length + pose_bone(rig, f'{side}ForeArm').length
        target = arm.head + board.vector(direction).normalized() * length * ARM_REACH
        place_arm(rig, side, target, board.vector(ELBOW_HINT), frame)


def grind_clip(rig, stance, width):
    clip = stance.copy()
    add_clip(rig, 'grind', clip)
    first = int(clip.frame_range[0])
    hold_at(clip, first)
    rest_pose(rig)
    use_action(rig, clip)
    bpy.context.scene.frame_set(first)
    sunk = hip_height(rig) - SINK
    pin_feet(rig, clip, width, lambda progress: (sunk, sunk))
    use_action(rig, clip)
    bpy.context.scene.frame_set(first)
    arms_out(rig, first)
    hold_at(clip, first)
    two_frame_hold(clip)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
    return clip
