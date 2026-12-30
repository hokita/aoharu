import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from common.pinned import require_pinned_blender
from sheet.images import load_pixels, save_png
from sheet.prep import crop_view, cutout
from sheet.views import FACE_SHEET, FACE_VIEWS, SHEET, VIEWS

CHARACTER_VIEWS = ('front', 'side', 'back')
BOARD_VIEWS = ('deck', 'base')
PADDING = 8

require_pinned_blender()
out = pathlib.Path(sys.argv[sys.argv.index('--') + 1])
sheet = load_pixels(SHEET)
for name in CHARACTER_VIEWS:
    save_png(cutout(crop_view(sheet, VIEWS[name]), PADDING), out / f'{name}.png')
for name in BOARD_VIEWS:
    save_png(crop_view(sheet, VIEWS[name]), out / f'{name}.png')
face_sheet = load_pixels(FACE_SHEET)
for name, box in FACE_VIEWS.items():
    save_png(cutout(crop_view(face_sheet, box), PADDING), out / f'{name}.png')
