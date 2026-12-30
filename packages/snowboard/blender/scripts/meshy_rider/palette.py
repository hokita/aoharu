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
    'skin': '#E8C2AC',
}
KEEP = {'lips': '#C77A72'}
PART_REGIONS = {
    'head': ('hair', 'tips', 'jacket', 'accent', 'skin'),
    'crown': ('hair', 'tips', 'jacket', 'accent', 'skin'),
    'torso': ('jacket', 'accent', 'pants'),
    'hands': ('gloves',),
    'legs': ('pants', 'accent'),
    'feet': ('boots', 'pants'),
}
FLAT_REGIONS = {'gloves'}
TONED_REGIONS = {'skin'}
TIPS_TOP = 0.47
HEAD_PARTS = ('head', 'crown')
RELABEL = {'crown': {'tips': 'crown_tips'}}
PAINTED_AS = {'crown_tips': 'hair'}
SHARPEN_AMOUNT = 0.6
SHARPEN_SIGMA = 1.5
GUTTER = 4
FACE_CLOSE = 12
MAX_DISTANCE = 60 / 255
SHADE_RANGE = (0.5, 1.6)
SHADE_RANGES = {'hair': (0.3, 2.5)}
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
    return split_crown(parts)


def split_crown(parts):
    if not parts['head']:
        return parts
    heights = [face.center.z for face in parts['head']]
    top = min(heights) + TIPS_TOP * (max(heights) - min(heights))
    parts['crown'] = [face for face in parts['head'] if face.center.z > top]
    parts['head'] = [face for face in parts['head'] if face.center.z <= top]
    return parts


def nearest_region(colours, regions):
    names = list(regions) + list(KEEP)
    codes = [SOURCE_COLOURS[name] for name in regions] + list(KEEP.values())
    targets = np.stack([hex_to_srgb(code) for code in codes])
    distance = np.linalg.norm(colours[:, None, :] - targets[None], axis=2)
    choice = distance.argmin(axis=1)
    near = distance.min(axis=1) < MAX_DISTANCE
    return {name: (choice == index) & near for index, name in enumerate(names) if name in regions}


def region_masks(body, parts, srgb):
    shape = srgb.shape[:2]
    masks = {}
    covered = np.zeros(shape, bool)
    for part, faces in parts.items():
        if not faces:
            continue
        inside = uv_mask(body, faces, shape)
        covered |= inside
        regions = PART_REGIONS[part]
        if len(regions) == 1:
            picked = {regions[0]: np.ones(int(inside.sum()), bool)}
        else:
            picked = nearest_region(srgb[inside], regions)
        for region, chosen in picked.items():
            name = RELABEL.get(part, {}).get(region, region)
            mask = np.zeros(shape, bool)
            mask[inside] = chosen
            masks[name] = masks.get(name, np.zeros(shape, bool)) | mask
    return {name: mask for name, mask in masks.items() if mask.any()}, covered


def recolour(linear, mask, target, flat, toned, shade_range):
    if flat:
        linear[mask] = target
        return
    interior = eroded(mask)
    if toned:
        median = np.median(linear[interior if interior.any() else mask], axis=0)
        linear[mask] *= target / np.maximum(median, 1e-6)
        return
    reference = linear[interior if interior.any() else mask] @ LUMA
    luma = linear[mask] @ LUMA
    ratio = np.clip(luma / max(float(np.median(reference)), 1e-6), *shade_range)
    linear[mask] = target[None] * ratio[:, None]


def dilated(mask, steps):
    grown = mask.copy()
    for _ in range(steps):
        grown[1:] |= grown[:-1].copy()
        grown[:-1] |= grown[1:].copy()
        grown[:, 1:] |= grown[:, :-1].copy()
        grown[:, :-1] |= grown[:, 1:].copy()
    return grown


def eroded(mask, steps=ERODE):
    inner = mask.copy()
    for _ in range(steps):
        inner[1:] &= inner[:-1].copy()
        inner[:-1] &= inner[1:].copy()
        inner[:, 1:] &= inner[:, :-1].copy()
        inner[:, :-1] &= inner[:, 1:].copy()
    return inner


def gaussian_kernel(sigma):
    radius = int(np.ceil(3 * sigma))
    offsets = np.arange(-radius, radius + 1)
    kernel = np.exp(-offsets ** 2 / (2 * sigma ** 2))
    return offsets, kernel / kernel.sum()


def blur_axis(values, axis, offsets, kernel):
    padded = np.pad(values, [(len(offsets) // 2,) * 2 if a == axis else (0, 0) for a in range(values.ndim)], mode='edge')
    size = values.shape[axis]
    return sum(
        weight * np.take(padded, np.arange(size) + offset + len(offsets) // 2, axis=axis)
        for offset, weight in zip(offsets, kernel)
    )


def masked_blur(linear, mask, sigma):
    offsets, kernel = gaussian_kernel(sigma)
    weight = mask.astype(np.float32)
    total = linear * weight[..., None]
    for axis in (0, 1):
        total = blur_axis(total, axis, offsets, kernel)
        weight = blur_axis(weight, axis, offsets, kernel)
    return total / np.maximum(weight, 1e-6)[..., None]


def sharpen(linear, mask):
    detail = linear - masked_blur(linear, mask, SHARPEN_SIGMA)
    linear[mask] += SHARPEN_AMOUNT * detail[mask]


def face_features(skin, head):
    closed = eroded(dilated(skin, FACE_CLOSE), FACE_CLOSE)
    return closed & head & ~skin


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
    parts = face_parts(body)
    masks, covered = region_masks(body, parts, srgb)
    head_faces = [face for part in HEAD_PARTS for face in parts[part]]
    head = uv_mask(body, head_faces, srgb.shape[:2]) if head_faces else np.zeros(srgb.shape[:2], bool)
    kept = face_features(masks.get('skin', np.zeros_like(head)), head)
    masks = {name: mask & ~kept for name, mask in masks.items()}
    linear = srgb_to_linear(srgb)
    for name, mask in masks.items():
        painted = PAINTED_AS.get(name, name)
        target = srgb_to_linear(hex_to_srgb(palette['regions'][painted]))
        shade_range = SHADE_RANGES.get(painted, SHADE_RANGE)
        recolour(linear, mask, target, name in FLAT_REGIONS, name in TONED_REGIONS, shade_range)
        if name in FLAT_REGIONS:
            linear[dilated(mask, GUTTER) & ~covered] = target
    if head.any():
        sharpen(linear, head & ~kept)
    pixels[..., :3] = linear_to_srgb(np.clip(linear, 0, 1))
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    regions = {name: sample_points(mask) for name, mask in masks.items() if name not in PAINTED_AS}
    return {'width': width, 'height': height, 'regions': {k: v for k, v in regions.items() if v}}
