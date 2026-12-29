import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy

from rider import board
from rider.export import export_glb
from rider.model import reset_scene
from rider.pinned import require_pinned_blender
from rider.pose import key_stance
from trellis_rider.autorig import rig_from_mesh
from trellis_rider.process import prepare_body


def attach_board(body, rig):
    deck = board.build()
    group = deck.vertex_groups.new(name='root')
    group.add(range(len(deck.data.vertices)), 1.0, 'REPLACE')
    bpy.ops.object.select_all(action='DESELECT')
    deck.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()


require_pinned_blender()
source, out = (pathlib.Path(arg) for arg in sys.argv[sys.argv.index('--') + 1:][:2])
out.mkdir(parents=True, exist_ok=True)
reset_scene()
body = prepare_body(source)
rig = rig_from_mesh(body)
attach_board(body, rig)
key_stance(rig)
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'rider.blend'), compress=True)
export_glb(out / 'rider.raw.glb')
