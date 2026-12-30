import math

import bpy

from .clips import add_clip, hold_at, two_frame_hold
from .feet import NOSE, TAIL, Lean, pin_feet, use_action
from .grab import rest_pose
from .posture import ride_posture

PRESS_LEAN = math.radians(24)

PRESSES = {
    'press_nose': Lean(NOSE, PRESS_LEAN),
    'press_tail': Lean(TAIL, PRESS_LEAN),
}


def keep_height(progress):
    return -math.inf, math.inf


def press_clip(rig, stance, name, lean, width):
    clip = stance.copy()
    add_clip(rig, name, clip)
    first = int(clip.frame_range[0])
    hold_at(clip, first)
    rest_pose(rig)
    pin_feet(rig, clip, width, keep_height, lean)
    hold_at(clip, first)
    two_frame_hold(clip)
    ride_posture(rig, clip)
    use_action(rig, clip)
    bpy.context.scene.frame_set(first)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
    return clip
