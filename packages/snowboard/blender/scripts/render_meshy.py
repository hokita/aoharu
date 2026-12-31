import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy

from meshy_rider.clips import import_glb
from meshy_rider.render import compare_with_sheet, render_clip, render_rest_views
from meshy_rider.seams import join_seams
from common.pinned import require_pinned_blender

CLIP_RESOLUTION = (480, 640)

require_pinned_blender()
board_glb, directory = (pathlib.Path(arg) for arg in sys.argv[sys.argv.index('--') + 1:][:2])
directory.mkdir(parents=True, exist_ok=True)
rig = next(obj for obj in bpy.data.objects if obj.type == 'ARMATURE')
for part in [obj for obj in bpy.data.objects if obj.type == 'MESH' and obj.find_armature() is rig]:
    join_seams(part)
board = next(obj for obj in import_glb(board_glb) if obj.type == 'MESH')
camera = render_rest_views(directory, rig, board)
compare_with_sheet(directory)
camera.data.ortho_scale = 2.4
scene = bpy.context.scene
scene.render.resolution_x, scene.render.resolution_y = CLIP_RESOLUTION
for track in rig.animation_data.nla_tracks:
    render_clip(directory, camera, rig, board, bpy.data.actions[track.name])
