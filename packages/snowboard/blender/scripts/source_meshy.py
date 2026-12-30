import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from common.pinned import require_pinned_blender
from common.scene import reset_scene
from meshy_rider.source_mesh import prepare_source_mesh

SOURCE_TRIANGLES = 40_000
DETAIL_SIZE = 2048

require_pinned_blender()
original, rigged, out = (pathlib.Path(arg) for arg in sys.argv[sys.argv.index('--') + 1:][:3])
reset_scene()
prepare_source_mesh(original, rigged, out, SOURCE_TRIANGLES, DETAIL_SIZE)
