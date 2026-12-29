from rider.render import STANCE_VIEW, VIEWS, setup_scene, shoot

from .compare import SHEET_TO_RENDER, figure, side_by_side
from .images import load_pixels, save_png
from .prep import crop_view
from .sheet import SHEET, VIEWS as SHEET_VIEWS

MIRRORED = {'side'}


def render_views(directory, rig, resolution=(768, 1024)):
    camera = setup_scene(resolution)
    rig.data.pose_position = 'REST'
    for name, azimuth in VIEWS.items():
        shoot(camera, directory / f'{name}.png', azimuth)
    rig.data.pose_position = 'POSE'
    shoot(camera, directory / 'stance.png', STANCE_VIEW)


def compare_with_sheet(directory):
    sheet = load_pixels(SHEET)
    for view, render_name in SHEET_TO_RENDER.items():
        render = figure(load_pixels(directory / f'{render_name}.png'))
        if view in MIRRORED:
            render = render[:, ::-1]
        pair = side_by_side(figure(crop_view(sheet, SHEET_VIEWS[view])), render)
        save_png(pair, directory / f'compare-{view}.png')
