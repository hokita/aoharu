import math

import bpy
from mathutils import Vector

from common.render import STANCE_VIEW, VIEWS, aim, setup_scene, shoot
from sheet.compare import figure, side_by_side
from sheet.images import load_pixels, save_png
from sheet.prep import crop_view
from sheet.views import SHEET, VIEWS as SHEET_VIEWS

from .feet import foot_positions, frames, use_action

BINDING_HEIGHT = 0.15
CLIP_VIEW = 35.0
FRAME_STEP = 2
SHEET_TO_RENDER = {'front': 'front', 'side': 'side', 'back': 'back', 'posed': 'stance'}


def place_board(board, rig):
    front, back = foot_positions(rig)
    middle = (front + back) / 2 - Vector((0, 0, BINDING_HEIGHT))
    along = front - back
    board.location = middle
    board.rotation_mode = 'XYZ'
    board.rotation_euler = (0.0, -math.atan2(along.z, along.xy.length), math.atan2(along.y, along.x))


def render_rest_views(directory, rig, board):
    camera = setup_scene((768, 1024))
    board.hide_render = True
    rig.data.pose_position = 'REST'
    for name, azimuth in VIEWS.items():
        shoot(camera, directory / f'{name}.png', azimuth)
    rig.data.pose_position = 'POSE'
    board.hide_render = False
    use_action(rig, bpy.data.actions['stance'])
    bpy.context.scene.frame_set(1)
    place_board(board, rig)
    shoot(camera, directory / 'stance.png', STANCE_VIEW)
    return camera


def render_clip(directory, camera, rig, board, action):
    use_action(rig, action)
    aim(camera, CLIP_VIEW)
    folder = directory / 'clips' / action.name
    folder.mkdir(parents=True, exist_ok=True)
    for index, frame in enumerate(frames(action)[::FRAME_STEP]):
        bpy.context.scene.frame_set(frame)
        place_board(board, rig)
        bpy.context.scene.render.filepath = str(folder / f'{index:04d}.png')
        bpy.ops.render.render(write_still=True)


def compare_with_sheet(directory):
    sheet = load_pixels(SHEET)
    for view, render_name in SHEET_TO_RENDER.items():
        render = figure(load_pixels(directory / f'{render_name}.png'))
        pair = side_by_side(figure(crop_view(sheet, SHEET_VIEWS[view])), render)
        save_png(pair, directory / f'compare-{view}.png')
