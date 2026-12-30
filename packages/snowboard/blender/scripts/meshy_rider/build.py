import math

import bpy
from mathutils import Matrix, Vector

from .clips import merge_clips
from .drift import remove_drift
from .feet import foot_spread, pin_feet
from .gloves import paint_gloves
from .head import ATTEMPT_ONE, graft_head, remove_helmet, remove_old_head
from .mesh import decimate, import_meshes, join, shrink_textures

STANCE = 'stance'
UNPINNED = {'fall'}
BOARD_LENGTH = 1.55
BOARD_TRIANGLES = 4000
BOARD_HEIGHT = 0.03
PART_TRIANGLES = {'body': 13_500, 'head': 10_000}


def clip_files(raw):
    return {path.stem: path for path in sorted((raw / 'clips').glob('*.glb'))}


def build_rider(raw):
    rig = merge_clips(raw / 'character.rigged.glb', clip_files(raw))
    clips = [bpy.data.actions[track.name] for track in rig.animation_data.nla_tracks]
    for action in clips:
        remove_drift(rig, action)
    width = foot_spread(rig, bpy.data.actions[STANCE])[0]
    for action in clips:
        if action.name not in UNPINNED | {STANCE}:
            pin_feet(rig, action, width)
    body = next(child for child in rig.children if child.type == 'MESH')
    body.name = 'body'
    remove_helmet(body)
    remove_old_head(body)
    paint_gloves(body)
    graft_head(rig, raw / 'head.glb', ATTEMPT_ONE)
    for part in (child for child in rig.children if child.type == 'MESH'):
        decimate(part, PART_TRIANGLES[part.name])
    shrink_textures()
    return rig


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
