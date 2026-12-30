import json
import pathlib

import numpy as np

from .uv import base_colour_image, uv_mask

PALETTE_FILE = pathlib.Path(__file__).resolve().parent.parent / 'palette.json'
SOURCE_COLOURS = {
    'hair': '#1E1F24',
    'tips': '#43697C',
    'jacket': '#638AA1',
    'accent': '#CF7C48',
    'pants': '#282A33',
    'boots': '#F1E7D8',
}
KEEP = {'skin': '#E8C2AC', 'lips': '#C77A72'}
PART_REGIONS = {
    'head': ('hair', 'tips', 'jacket', 'accent'),
    'torso': ('jacket', 'accent', 'pants'),
    'hands': ('gloves',),
    'legs': ('pants', 'accent'),
    'feet': ('boots', 'pants'),
}
FLAT_REGIONS = {'gloves'}
MAX_DISTANCE = 60 / 255
SHADE_RANGE = (0.5, 1.6)
SAMPLES = 200
ERODE = 2
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)


def load_palette(path=PALETTE_FILE):
    return json.loads(pathlib.Path(path).read_text())


def hex_to_srgb(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def srgb_to_linear(value):
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(value):
    return np.where(value <= 0.0031308, value * 12.92, 1.055 * np.power(value, 1 / 2.4) - 0.055)


def part_of(bone):
    name = bone.split(':')[-1]
    if 'Hand' in name:
        return 'hands'
    if 'Foot' in name or 'Toe' in name:
        return 'feet'
    if 'Leg' in name:
        return 'legs'
    if 'Head' in name or 'Neck' in name:
        return 'head'
    return 'torso'


def face_parts(body):
    names = {group.index: part_of(group.name) for group in body.vertex_groups}
    verts = body.data.vertices
    parts = {part: [] for part in PART_REGIONS}
    for face in body.data.polygons:
        weights = {}
        for index in face.vertices:
            for group in verts[index].groups:
                part = names[group.group]
                weights[part] = weights.get(part, 0.0) + group.weight
        if weights:
            parts[max(weights, key=weights.get)].append(face)
    return parts


def nearest_region(colours, regions):
    names = list(regions) + list(KEEP)
    codes = [SOURCE_COLOURS[name] for name in regions] + list(KEEP.values())
    targets = np.stack([hex_to_srgb(code) for code in codes])
    distance = np.linalg.norm(colours[:, None, :] - targets[None], axis=2)
    choice = distance.argmin(axis=1)
    near = distance.min(axis=1) < MAX_DISTANCE
    return {name: (choice == index) & near for index, name in enumerate(names) if name in regions}


def region_masks(body, srgb):
    shape = srgb.shape[:2]
    masks = {}
    for part, faces in face_parts(body).items():
        if not faces:
            continue
        inside = uv_mask(body, faces, shape)
        regions = PART_REGIONS[part]
        if len(regions) == 1:
            picked = {regions[0]: np.ones(int(inside.sum()), bool)}
        else:
            picked = nearest_region(srgb[inside], regions)
        for name, chosen in picked.items():
            mask = np.zeros(shape, bool)
            mask[inside] = chosen
            masks[name] = masks.get(name, np.zeros(shape, bool)) | mask
    return {name: mask for name, mask in masks.items() if mask.any()}


def recolour(linear, mask, target, flat):
    if flat:
        linear[mask] = target
        return
    interior = eroded(mask)
    reference = linear[interior if interior.any() else mask] @ LUMA
    luma = linear[mask] @ LUMA
    ratio = np.clip(luma / max(float(np.median(reference)), 1e-6), *SHADE_RANGE)
    linear[mask] = target[None] * ratio[:, None]


def eroded(mask):
    inner = mask.copy()
    for _ in range(ERODE):
        inner[1:] &= inner[:-1].copy()
        inner[:-1] &= inner[1:].copy()
        inner[:, 1:] &= inner[:, :-1].copy()
        inner[:, :-1] &= inner[:, 1:].copy()
    return inner


def sample_points(mask):
    height = mask.shape[0]
    found = np.flatnonzero(eroded(mask))
    picked = found[np.linspace(0, len(found) - 1, min(SAMPLES, len(found))).astype(int)]
    rows, cols = np.unravel_index(picked, mask.shape)
    return [[int(x), int(height - 1 - y)] for x, y in zip(cols, rows)]


def apply_palette(body, palette):
    image = base_colour_image(body)
    width, height = image.size
    pixels = np.array(image.pixels[:], np.float32).reshape(height, width, 4)
    srgb = pixels[..., :3]
    masks = region_masks(body, srgb)
    linear = srgb_to_linear(srgb)
    for name, mask in masks.items():
        target = srgb_to_linear(hex_to_srgb(palette['regions'][name]))
        recolour(linear, mask, target, name in FLAT_REGIONS)
    pixels[..., :3] = linear_to_srgb(np.clip(linear, 0, 1))
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    regions = {name: sample_points(mask) for name, mask in masks.items()}
    return {'width': width, 'height': height, 'regions': {k: v for k, v in regions.items() if v}}
