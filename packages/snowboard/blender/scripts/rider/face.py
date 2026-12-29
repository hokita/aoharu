import math

from . import anatomy as A
from .paint import arc, canvas, ellipse, srgb, to_image

UV_HALF_WIDTH = 0.09
UV_HALF_HEIGHT = 0.13
SIZE = 512


def face_uv(x, z):
    return (0.5 + x / (2 * UV_HALF_WIDTH), 0.5 + (z - A.HEAD_CENTRE) / (2 * UV_HALF_HEIGHT))


def eye(pixels, side):
    cu, cv = face_uv(0.035 * side, 1.484)
    ellipse(pixels, (cu, cv), (0.085, 0.078), srgb('#ffffff'))
    ellipse(pixels, (cu, cv - 0.006), (0.062, 0.074), srgb('#2c3550'))
    ellipse(pixels, (cu, cv - 0.018), (0.05, 0.05), srgb('#5a7fb0'))
    ellipse(pixels, (cu, cv - 0.004), (0.03, 0.036), srgb('#141826'))
    ellipse(pixels, (cu - 0.022, cv + 0.026), (0.017, 0.019), srgb('#ffffff'))
    ellipse(pixels, (cu + 0.02, cv - 0.034), (0.008, 0.008), srgb('#ffffff', 0.9))
    lid_tilt = 0.12 * side
    arc(pixels, (cu, cv - 0.01), (0.092, 0.088), math.pi * 0.12, math.pi * 0.9, 0.022,
        srgb('#191b24'))
    arc(pixels, (cu + 0.06 * side, cv + 0.046), (0.03, 0.02), -0.6 + lid_tilt, 0.9 + lid_tilt,
        0.01, srgb('#191b24'))
    arc(pixels, (cu, cv + 0.02), (0.07, 0.09), -math.pi * 0.78, -math.pi * 0.22, 0.008,
        srgb('#6b4a48', 0.8))
    arc(pixels, (cu + 0.004 * side, cv + 0.07), (0.075, 0.08), math.pi * 0.25, math.pi * 0.75,
        0.012, srgb('#2a2630'))


def build_face_image():
    pixels = canvas(SIZE, SIZE, srgb('#f7dccb'))
    for side in (-1, 1):
        blush_u, blush_v = face_uv(0.052 * side, 1.447)
        ellipse(pixels, (blush_u, blush_v), (0.07, 0.03), srgb('#f2a3a0', 0.45), softness=0.03)
        eye(pixels, side)
    mouth_u, mouth_v = face_uv(0.0, 1.426)
    arc(pixels, (mouth_u, mouth_v + 0.03), (0.05, 0.035), -math.pi * 0.8, -math.pi * 0.2, 0.011,
        srgb('#9b4a48'))
    nose_u, nose_v = face_uv(0.0, 1.455)
    ellipse(pixels, (nose_u + 0.006, nose_v), (0.008, 0.006), srgb('#d9a896', 0.8))
    return to_image('face', pixels)
