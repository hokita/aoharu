import numpy as np

from .prep import foreground
from .raster import bounding_box, resize

MARGIN = 0.03
GAP = 24
PAIR_HEIGHT = 720
SHEET_TO_RENDER = {'front': 'front', 'side': 'side', 'back': 'back', 'posed': 'stance'}


def figure(pixels):
    top, bottom, left, right = bounding_box(foreground(pixels))
    pad = round((bottom - top) * MARGIN)
    height, width = pixels.shape[:2]
    return pixels[max(0, top - pad):min(height, bottom + pad), max(0, left - pad):min(width, right + pad)]


def side_by_side(left, right, height=PAIR_HEIGHT, gap=GAP):
    gutter = np.ones((height, gap, 4), dtype=np.float32)
    pair = np.concatenate([resize(left, height), gutter, resize(right, height)], axis=1)
    pair[..., 3] = 1.0
    return pair
