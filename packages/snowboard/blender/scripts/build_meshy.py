import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy

from meshy_rider.build import build_board, build_rider
from meshy_rider.parts import merge_parts
from common.export import export_glb
from common.scene import reset_scene
from common.pinned import require_pinned_blender

require_pinned_blender()
raw, out, samples_file = (pathlib.Path(arg) for arg in sys.argv[sys.argv.index('--') + 1:][:3])
out.mkdir(parents=True, exist_ok=True)
reset_scene()
rig, samples = build_rider(raw)
samples_file.write_text(json.dumps(samples, separators=(',', ':')) + '\n')
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'rider.blend'), compress=True)
merge_parts(rig)
export_glb(out / 'rider.raw.glb', 'WEBP')
reset_scene()
build_board(raw / 'board.glb')
export_glb(out / 'board.raw.glb', 'WEBP')
