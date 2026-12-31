import math

import bpy

from .clips import add_clip, hold_at, two_frame_hold
from .feet import HEEL_EDGE, Lean, pin_feet, riding_hip_height, use_action
from .grab import rest_pose
from .posture import HEEL_SIDE, ride_posture

BRAKE_LEAN = Lean(HEEL_EDGE, math.radians(28))
BRAKE_KNEE = math.radians(88)


def brake_clip(rig, stance, width):
    clip = stance.copy()
    add_clip(rig, 'brake', clip)
    first = int(clip.frame_range[0])
    hold_at(clip, first)
    rest_pose(rig)
    ceiling = riding_hip_height(rig, width, BRAKE_KNEE)
    pin_feet(rig, clip, width, lambda progress: (-math.inf, ceiling), BRAKE_LEAN)
    hold_at(clip, first)
    two_frame_hold(clip)
    ride_posture(rig, clip, HEEL_SIDE)
    use_action(rig, clip)
    bpy.context.scene.frame_set(first)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
    return clip
