import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from common.pinned import require_pinned_blender
from common.scene import reset_scene
from meshy_rider.garment_source import prepare_garments

require_pinned_blender()
rigged, mesh, original, generated_head, out, samples_file = (pathlib.Path(arg) for arg in sys.argv[sys.argv.index('--') + 1:][:6])
reset_scene()
samples = prepare_garments(rigged, mesh, original, generated_head, out)
samples_file.write_text(json.dumps(samples, separators=(',', ':')) + '\n')
