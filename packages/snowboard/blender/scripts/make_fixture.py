import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy

from rider.model import reset_scene
from rider.pinned import require_pinned_blender
from trellis_rider.fixture import build_fixture

require_pinned_blender()
out = pathlib.Path(sys.argv[sys.argv.index('--') + 1])
out.mkdir(parents=True, exist_ok=True)
reset_scene()
build_fixture()
bpy.ops.export_scene.gltf(filepath=str(out / 'rider.trellis.glb'), export_format='GLB', export_yup=True,
                          export_extras=False, export_image_format='WEBP')
