import bpy
import numpy as np


def canvas(width, height, colour):
    pixels = np.zeros((height, width, 4), dtype=np.float32)
    pixels[:, :] = colour
    return pixels


def grid(pixels):
    height, width = pixels.shape[:2]
    ys, xs = np.mgrid[0:height, 0:width].astype(np.float32)
    return (xs + 0.5) / width, (ys + 0.5) / height


def blend(pixels, coverage, colour):
    alpha = np.clip(coverage, 0.0, 1.0)[..., None] * colour[3]
    pixels[..., :3] = pixels[..., :3] * (1 - alpha) + np.array(colour[:3]) * alpha


def ellipse(pixels, centre, radii, colour, softness=0.004, angle=0.0):
    u, v = grid(pixels)
    du, dv = u - centre[0], v - centre[1]
    c, s = np.cos(angle), np.sin(angle)
    ru, rv = du * c + dv * s, -du * s + dv * c
    distance = np.sqrt((ru / radii[0]) ** 2 + (rv / radii[1]) ** 2)
    scale = min(radii)
    blend(pixels, (1 - distance) * scale / softness, colour)


def arc(pixels, centre, radii, start, end, width, colour, softness=0.003):
    u, v = grid(pixels)
    du, dv = (u - centre[0]) / radii[0], (v - centre[1]) / radii[1]
    angle = np.arctan2(dv, du)
    radial = np.abs(np.sqrt(du ** 2 + dv ** 2) - 1.0) * min(radii)
    inside = (angle >= start) & (angle <= end)
    blend(pixels, np.where(inside, (width / 2 - radial) / softness, 0.0), colour)


def to_image(name, pixels):
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(name, width=width, height=height, alpha=False)
    image.pixels.foreach_set(np.ascontiguousarray(pixels).ravel())
    image.pack()
    return image


def srgb(code, alpha=1.0):
    return [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [alpha]
