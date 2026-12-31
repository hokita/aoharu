import math

import bpy
from mathutils import Matrix, Vector

from .brake import brake_clip
from .clips import merge_clips
from .drift import remove_drift
from .feet import HEEL_EDGE, Lean, carve_range, foot_spread, landing_range, pin_feet, steady_range
from .grab import GRABS, grab_clip
from .grind import grind_clip
from .press import PRESSES, press_clip
from .mesh import decimate, import_meshes, join, shrink_textures
from .palette import apply_palette, load_palette
from .surface import roughness_image
from .wobble import wobble_clip
from .posture import HEEL_SIDE, TOE_SIDE, ride_posture
from .ready import ready_clip
from .seams import smooth_seams
from .skin import reskin
from .soles import flatten_feet, rest_feet
from .source_mesh import swap_body
from .uv import base_colour_image

STANCE = 'stance'
JUMP = 'jump'
HIP_RANGES = {'carve_left': carve_range, 'carve_right': carve_range, 'landing': landing_range}
LEANS = {'carve_left': Lean(HEEL_EDGE, math.radians(30))}
CARVE_SIDES = {'carve_left': HEEL_SIDE, 'carve_right': TOE_SIDE}
UNPINNED = {'fall'}
BOARD_LENGTH = 1.55
BOARD_TRIANGLES = 4000
BOARD_HEIGHT = 0.03


def clip_files(raw):
    return {path.stem: path for path in sorted((raw / 'clips').glob('*.glb'))}


def build_rider(raw):
    rig = merge_clips(raw / 'character.rigged.glb', clip_files(raw))
    clips = [bpy.data.actions[track.name] for track in rig.animation_data.nla_tracks]
    for action in clips:
        remove_drift(rig, action)
    width = foot_spread(rig, bpy.data.actions[STANCE])[0]
    ready_clip(rig, bpy.data.actions[STANCE], width)
    for action in clips:
        if action.name not in UNPINNED:
            hip_range = HIP_RANGES.get(action.name, steady_range)(rig, width)
            pin_feet(rig, action, width, hip_range, LEANS.get(action.name))
            ride_posture(rig, action, CARVE_SIDES.get(action.name, 0))
    for name, grab in GRABS.items():
        grab_clip(rig, bpy.data.actions[JUMP], name, grab, width)
    grind_clip(rig, bpy.data.actions[STANCE], width)
    for name, lean in PRESSES.items():
        press_clip(rig, bpy.data.actions[STANCE], name, lean, width)
    brake_clip(rig, bpy.data.actions[STANCE], width)
    wobble_clip(rig, bpy.data.actions[STANCE], width)
    rest = rest_feet(rig)
    for track in rig.animation_data.nla_tracks:
        flatten_feet(rig, bpy.data.actions[track.name], rest)
    body = next(child for child in rig.children if child.type == 'MESH')
    body.name = 'body'
    swap_body(rig, body, raw / 'character.mesh.glb')
    reskin(rig, body)
    smooth_seams(body)
    shrink_textures(sharp=base_colour_image(body), soft=roughness_image(body))
    return rig, apply_palette(body, load_palette())


def bounds(obj):
    corners = [Vector(c) for c in obj.bound_box]
    low = Vector(min(c[i] for c in corners) for i in range(3))
    high = Vector(max(c[i] for c in corners) for i in range(3))
    return low, high


def lay_flat(obj):
    low, high = bounds(obj)
    size = high - low
    if size.y < size.z:
        obj.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))


def centre_and_scale(obj):
    low, high = bounds(obj)
    scale = BOARD_LENGTH / max(high - low)
    obj.data.transform(Matrix.Scale(scale, 4) @ Matrix.Translation(-(low + high) / 2))
    height = (high.z - low.z) * scale
    if height > BOARD_HEIGHT:
        obj.data.transform(Matrix.Scale(BOARD_HEIGHT / height, 4, Vector((0, 0, 1))))


def build_board(source):
    board = join(import_meshes(source))
    board.name = board.data.name = 'board'
    lay_flat(board)
    centre_and_scale(board)
    decimate(board, BOARD_TRIANGLES)
    shrink_textures()
    return board
