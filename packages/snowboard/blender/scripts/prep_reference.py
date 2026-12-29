import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from rider.pinned import require_pinned_blender
from trellis_rider.images import load_pixels, save_png
from trellis_rider.prep import crop_view, model_input
from trellis_rider.sheet import SHEET, VIEWS

require_pinned_blender()
out = pathlib.Path(sys.argv[sys.argv.index('--') + 1])
save_png(model_input(crop_view(load_pixels(SHEET), VIEWS['front'])), out / 'front.png')
