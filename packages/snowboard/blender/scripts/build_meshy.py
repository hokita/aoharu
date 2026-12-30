import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy

from meshy_rider.build import build_board, build_rider
from rider.export import export_glb
from rider.model import reset_scene
from rider.pinned import require_pinned_blender

require_pinned_blender()
raw, out = (pathlib.Path(arg) for arg in sys.argv[sys.argv.index('--') + 1:][:2])
out.mkdir(parents=True, exist_ok=True)
reset_scene()
build_rider(raw)
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'rider.blend'), compress=True)
export_glb(out / 'rider.raw.glb', 'WEBP')
reset_scene()
build_board(raw / 'board.glb')
export_glb(out / 'board.raw.glb', 'WEBP')
