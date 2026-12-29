import numpy as np

from .raster import bounding_box, resize

BACKGROUND_TOLERANCE = 0.10
FLOOR_BAND = 0.1
SHADOW_MIN_LIGHTNESS = 0.5
SHADOW_MAX_SPREAD = 0.06
SHADOW_MIN_COOLNESS = 0.015
MODEL_INPUT_LIMIT = 1024


def border_colour(pixels):
    border = np.concatenate([pixels[0], pixels[-1], pixels[:, 0], pixels[:, -1]])
    return np.median(border[:, :3], axis=0)


def grow(region, allowed):
    padded = np.pad(region, 1)
    neighbours = padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]
    return region | (neighbours & allowed)


def floor_shadow(pixels):
    rgb = pixels[..., :3]
    cool = rgb[..., 2] - rgb[..., 0] > SHADOW_MIN_COOLNESS
    grey = rgb.max(axis=2) - rgb.min(axis=2) < SHADOW_MAX_SPREAD
    light = rgb.mean(axis=2) > SHADOW_MIN_LIGHTNESS
    band = np.zeros(rgb.shape[:2], dtype=bool)
    band[int(len(band) * (1 - FLOOR_BAND)):] = True
    return cool & grey & light & band


def foreground(pixels):
    similar = np.abs(pixels[..., :3] - border_colour(pixels)).sum(axis=2) < BACKGROUND_TOLERANCE
    similar |= floor_shadow(pixels)
    background = np.zeros_like(similar)
    background[[0, -1], :] = similar[[0, -1], :]
    background[:, [0, -1]] = similar[:, [0, -1]]
    while True:
        grown = grow(background, similar)
        if np.array_equal(grown, background):
            return ~background
        background = grown


def crop_view(pixels, box):
    height, width = pixels.shape[:2]
    left, right, top, bottom = box
    return pixels[int(top * height):int(bottom * height), int(left * width):int(right * width)]


def model_input(pixels, limit=MODEL_INPUT_LIMIT):
    mask = foreground(pixels)
    top, bottom, left, right = bounding_box(mask)
    side = max(bottom - top, right - left)
    square = np.zeros((side, side, 3), dtype=np.float32)
    oy, ox = (side - (bottom - top)) // 2, (side - (right - left)) // 2
    region = pixels[top:bottom, left:right, :3] * mask[top:bottom, left:right, None]
    square[oy:oy + bottom - top, ox:ox + right - left] = region
    return resize(square, limit, limit) if side > limit else square


def cutout(pixels, padding):
    mask = foreground(pixels)
    top, bottom, left, right = bounding_box(mask)
    height, width = pixels.shape[:2]
    top, left = max(top - padding, 0), max(left - padding, 0)
    bottom, right = min(bottom + padding, height), min(right + padding, width)
    rgba = pixels[top:bottom, left:right, :4].copy()
    rgba[..., 3] = mask[top:bottom, left:right]
    return rgba
