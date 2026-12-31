import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy

from common.pinned import require_pinned_blender
from common.scene import reset_scene
from meshy_rider.stretch import joint_shares, parse_baseline, regressions

require_pinned_blender()
args = sys.argv[sys.argv.index('--') + 1:]
rider, out = pathlib.Path(args[0]), pathlib.Path(args[1])
reset_scene()
bpy.ops.import_scene.gltf(filepath=str(rider))
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.find_armature() is rig]
shares = joint_shares(rig, meshes)
out.write_text(json.dumps(shares, indent=1) + '\n')
if len(args) == 4:
    found = regressions(shares, parse_baseline(json.loads(pathlib.Path(args[2]).read_text())), float(args[3]))
    if found:
        raise SystemExit('area stretch worse than the baseline:\n' + '\n'.join(found))
