import bpy
from mathutils import Matrix, Vector

from trellis_rider.process import decimate, import_meshes, join, shrink_textures

from .clips import merge_clips
from .feet import foot_spread, pin_feet

STANCE = 'stance'
UNPINNED = {'fall'}
BOARD_LENGTH = 1.55
BOARD_TRIANGLES = 4000


def clip_files(raw):
    return {path.stem: path for path in sorted((raw / 'clips').glob('*.glb'))}


def build_rider(raw):
    rig = merge_clips(raw / 'character.rigged.glb', clip_files(raw))
    width = foot_spread(rig, bpy.data.actions[STANCE])[0]
    for track in rig.animation_data.nla_tracks:
        if track.name not in UNPINNED | {STANCE}:
            pin_feet(rig, bpy.data.actions[track.name], width)
    for body in (child for child in rig.children if child.type == 'MESH'):
        decimate(body)
    shrink_textures()
    return rig


def centre_and_scale(obj):
    corners = [Vector(c) for c in obj.bound_box]
    low = Vector(min(c[i] for c in corners) for i in range(3))
    high = Vector(max(c[i] for c in corners) for i in range(3))
    scale = BOARD_LENGTH / max(high - low)
    obj.data.transform(Matrix.Scale(scale, 4) @ Matrix.Translation(-(low + high) / 2))


def build_board(source):
    board = join(import_meshes(source))
    board.name = board.data.name = 'board'
    centre_and_scale(board)
    decimate(board, BOARD_TRIANGLES)
    shrink_textures()
    return board
