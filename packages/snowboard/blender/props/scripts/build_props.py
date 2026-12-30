import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy

from props.build import build_props, reset_scene

VERSION_FILE = pathlib.Path(__file__).resolve().parents[2] / 'VERSION'

pinned = VERSION_FILE.read_text().strip()
if bpy.app.version_string != pinned:
    raise SystemExit(f'Blender {pinned} is pinned in {VERSION_FILE}; this is {bpy.app.version_string}')

out = pathlib.Path(sys.argv[sys.argv.index('--') + 1])
out.mkdir(parents=True, exist_ok=True)
reset_scene()
build_props()
bpy.ops.export_scene.gltf(
    filepath=str(out / 'props.raw.glb'),
    export_format='GLB',
    export_animations=False,
    export_extras=False,
    export_cameras=False,
    export_lights=False,
    export_yup=True,
    export_vertex_color='MATERIAL',
    export_image_format='AUTO',
    export_copyright='aoharu',
)
