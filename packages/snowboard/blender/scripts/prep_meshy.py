import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from common.pinned import require_pinned_blender
from sheet.images import load_pixels, save_png
from sheet.prep import above, crop_view, cutout
from sheet.views import (
    FACE_SHEET,
    FACE_V2_SHEET,
    FACE_V2_VIEWS,
    FACE_VIEWS,
    FULLBODY_SHEET,
    FULLBODY_VIEWS,
    HAIR_CUT,
    HAIR_V2_VIEWS,
    SHEET,
    VIEWS,
)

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
for sheet_path, views in ((FULLBODY_SHEET, FULLBODY_VIEWS), (FACE_V2_SHEET, FACE_V2_VIEWS)):
    v2_sheet = load_pixels(sheet_path)
    for name, box in views.items():
        save_png(cutout(crop_view(v2_sheet, box), PADDING), out / f'{name}.png')
face_v2_sheet = load_pixels(FACE_V2_SHEET)
for name, box in HAIR_V2_VIEWS.items():
    save_png(cutout(above(crop_view(face_v2_sheet, box), HAIR_CUT), PADDING), out / f'{name}.png')
