import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy

from rider.export import export_glb
from rider.model import build_rider, reset_scene
from rider.pinned import require_pinned_blender

require_pinned_blender()
out = pathlib.Path(sys.argv[sys.argv.index('--') + 1])
out.mkdir(parents=True, exist_ok=True)
reset_scene()
build_rider()
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'rider.blend'), compress=True)
export_glb(out / 'rider.raw.glb')
