import numpy as np

import bpy

from .face_region import LANDMARKS
from .face_tone import smoothstep, texel_surface
from .palette import LUMA, SAMPLES, SHADE_RANGES, hex_to_srgb, linear_to_srgb, srgb_to_linear
from .uv import base_colour_image

FADE_START_ABOVE_MOUTH = 0.65
FADE_FULL_BELOW_MOUTH = 0.23
HAIR_OCCLUSION = 0.2
BANDS = 24


def band_reference(luma, depth):
    bands = np.minimum((depth * BANDS).astype(int), BANDS - 1)
    present = np.unique(bands)
    centres = np.array([float(np.median(depth[bands == band])) for band in present])
    medians = np.array([max(float(np.median(luma[bands == band])), 1e-6) for band in present])
    if len(present) < 2:
        return np.full_like(depth, medians[0])
    start = medians[0] - centres[0] * (medians[1] - medians[0]) / (centres[1] - centres[0])
    end = medians[-1] + (1 - centres[-1]) * (medians[-1] - medians[-2]) / (centres[-1] - centres[-2])
    ends = np.maximum([start, end], 1e-6)
    return np.interp(depth, np.r_[0.0, centres, 1.0], np.r_[ends[0], medians, ends[1]])


def fade_heights(landmarks=LANDMARKS):
    eyes = (landmarks['right_eye'][2] + landmarks['left_eye'][2]) / 2
    mouth = landmarks['mouth'][2]
    span = eyes - mouth
    return mouth + FADE_START_ABOVE_MOUTH * span, mouth - FADE_FULL_BELOW_MOUTH * span


def lifted_occlusion(occlusion, strength=HAIR_OCCLUSION):
    return 1 - strength * (1 - occlusion)


def fade_blend(heights, fade):
    start, full = fade
    return smoothstep((0.0, 1.0), (start - heights) / (start - full))


def fade_samples(rows, cols, blend, size, count=SAMPLES):
    regions = {}
    for name, settled in (('hair', blend <= 0.0), ('tips', blend >= 1.0)):
        found = np.flatnonzero(settled)
        picked = found[np.linspace(0, len(found) - 1, min(count, len(found))).astype(int)] if len(found) else found
        points = [[int(cols[i]), int(size - 1 - rows[i])] for i in picked]
        regions[name] = {'material': 'head', 'width': size, 'height': size, 'points': points}
    return regions


def hair_colours(linear, heights, hair, tips, fade, shade_range=SHADE_RANGES['hair']):
    top, bottom = heights.max(), heights.min()
    depth = (top - heights) / max(top - bottom, 1e-6)
    blend = fade_blend(heights, fade)[:, None]
    target = hair[None] * (1 - blend) + tips[None] * blend
    luma = linear @ LUMA
    ratio = np.clip(luma / band_reference(luma, depth), *shade_range)
    return target * ratio[:, None]


def tone_hair(obj, faces, palette):
    image = base_colour_image(obj)
    size = image.size[0]
    pixels = np.array(image.pixels[:], np.float32).reshape(size, size, 4)
    points, _, covered = texel_surface(obj, faces, size)
    hair, tips = (srgb_to_linear(hex_to_srgb(palette['regions'][name])) for name in ('hair', 'tips'))
    linear = srgb_to_linear(pixels[covered, :3])
    heights = points[covered][:, 2]
    pixels[covered, :3] = linear_to_srgb(np.clip(hair_colours(linear, heights, hair, tips, fade_heights()), 0, 1))
    store(image, pixels)
    lift_hair_occlusion(obj, faces)
    rows, cols = np.nonzero(covered)
    return fade_samples(rows, cols, fade_blend(heights, fade_heights()), size)


def store(image, pixels):
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()


def lift_hair_occlusion(obj, faces):
    image = bpy.data.images[f'{obj.name}_orm']
    size = image.size[0]
    pixels = np.array(image.pixels[:], np.float32).reshape(size, size, 4)
    _, _, covered = texel_surface(obj, faces, size)
    pixels[covered, 0] = lifted_occlusion(pixels[covered, 0])
    store(image, pixels)
