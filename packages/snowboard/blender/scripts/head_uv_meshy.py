import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from common.pinned import require_pinned_blender
from common.scene import reset_scene
from meshy_rider.garment_source import export_face_weighted_head

require_pinned_blender()
rigged, mesh, original, out = (pathlib.Path(arg) for arg in sys.argv[sys.argv.index('--') + 1:][:4])
reset_scene()
faces, face = export_face_weighted_head(rigged, mesh, original, out)
sys.stdout.write(f'{out}: {faces} faces, {face} on the face\n')
