import json
import pathlib

import numpy as np
from mathutils.kdtree import KDTree

from .surface import paint_roughness
from .uv import base_colour_image, uv_islands, uv_mask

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
    'legs': ('pants', 'accent', 'jacket'),
    'feet': ('boots', 'pants'),
    'face': ('hair', 'tips', 'skin'),
}
GUTTER_REGIONS = {'gloves'}
MATERIALS = {'gloves': ('skin', 'pants')}
KEPT_REGIONS = {'skin'}
TIPS_TOP = 0.47
HEAD_PARTS = ('head', 'crown', 'face')
OWN_FACES = ('crown',)
RELABEL = {'crown': {'tips': 'crown_tips'}}
PAINTED_AS = {'crown_tips': 'hair'}
GUTTER = 4
FACE_CLOSE = 12
MAX_DISTANCE = 60 / 255
MAX_SHADE_DISTANCE = 0.14
SHADE_INVARIANT_PARTS = {'torso': 0.08, 'legs': 0.08}
SHADE_RANGE = (0.5, 1.6)
SHADE_RANGES = {'hair': (0.3, 2.5), 'gloves': (0.3, 2.5)}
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


def transferred_parts(body, parts, covering):
    owner = {face.index: part for part, faces in parts.items() for face in faces}
    tree = KDTree(len(body.data.polygons))
    for face in body.data.polygons:
        tree.insert(body.matrix_world @ face.center, face.index)
    tree.balance()
    moved = {part: [] for part in parts}
    for face in covering.data.polygons:
        _, index, _ = tree.find(covering.matrix_world @ face.center)
        part = owner.get(index)
        if part is not None:
            moved[part].append(face)
    return moved


def split_crown(parts):
    if not parts['head']:
        return parts
    heights = [face.center.z for face in parts['head']]
    top = min(heights) + TIPS_TOP * (max(heights) - min(heights))
    parts['crown'] = [face for face in parts['head'] if face.center.z > top]
    parts['head'] = [face for face in parts['head'] if face.center.z <= top]
    return parts


def chromaticity(colours):
    total = np.maximum(colours.sum(axis=-1, keepdims=True), 1e-6)
    return colours / total, total[..., 0]


def shade_distance(colours, targets, level_weight):
    hue, level = chromaticity(colours)
    target_hue, target_level = chromaticity(targets)
    hue_gap = np.linalg.norm(hue[:, None, :] - target_hue[None], axis=2)
    level_gap = np.abs(np.log(np.maximum(level[:, None], 1e-6) / target_level[None]))
    return hue_gap + level_weight * level_gap


def nearest_region(colours, regions, level_weight=None):
    names = list(regions) + list(KEEP)
    codes = [SOURCE_COLOURS[name] for name in regions] + list(KEEP.values())
    targets = np.stack([hex_to_srgb(code) for code in codes])
    distance = np.linalg.norm(colours[:, None, :] - targets[None], axis=2)
    if level_weight is None:
        choice = distance.argmin(axis=1)
        near = distance.min(axis=1) < MAX_DISTANCE
    else:
        shaded = shade_distance(colours, targets, level_weight)
        choice = shaded.argmin(axis=1)
        near = shaded.min(axis=1) < MAX_SHADE_DISTANCE
    return {name: (choice == index) & near for index, name in enumerate(names) if name in regions}


def keep_tips_on_hair(part_masks, islands):
    hair = part_masks['tips'] | part_masks.get('hair', np.zeros_like(part_masks['tips']))
    for island in islands:
        if (part_masks['jacket'] & island).sum() > (hair & island).sum():
            moved = part_masks['tips'] & island
            part_masks['jacket'] |= moved
            part_masks['tips'] &= ~moved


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
            picked = nearest_region(srgb[inside], regions, SHADE_INVARIANT_PARTS.get(part))
        part_masks = {}
        for region, chosen in picked.items():
            mask = np.zeros(shape, bool)
            mask[inside] = chosen
            part_masks[region] = mask
        if 'tips' in part_masks and 'jacket' in part_masks:
            keep_tips_on_hair(part_masks, [uv_mask(body, island, shape) for island in uv_islands(body, faces)])
        for region, mask in part_masks.items():
            name = RELABEL.get(part, {}).get(region, region)
            masks[name] = masks.get(name, np.zeros(shape, bool)) | mask
    return {name: mask for name, mask in masks.items() if mask.any()}, covered


def material_masks(linear, mask, sources):
    lumas = [float(srgb_to_linear(hex_to_srgb(SOURCE_COLOURS[source])) @ LUMA) for source in sources]
    bright = mask & (linear @ LUMA >= np.sqrt(lumas[0] * lumas[1]))
    return [bright, mask & ~bright]


def recolour(linear, mask, target, shade_range):
    interior = eroded(mask)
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


def face_features(skin, head):
    closed = eroded(dilated(skin, FACE_CLOSE), FACE_CLOSE)
    return closed & head & ~skin


def sample_points(mask):
    height = mask.shape[0]
    found = np.flatnonzero(eroded(mask))
    picked = found[np.linspace(0, len(found) - 1, min(SAMPLES, len(found))).astype(int)]
    rows, cols = np.unravel_index(picked, mask.shape)
    return [[int(x), int(height - 1 - y)] for x, y in zip(cols, rows)]


def with_labelled_face(parts, labelled_head):
    labelled = {int(index) for index in labelled_head}
    moved = {part: [face for face in faces if part in OWN_FACES or face.index not in labelled] for part, faces in parts.items()}
    moved['face'] = [face for part, faces in parts.items() if part not in OWN_FACES for face in faces if face.index in labelled]
    return moved


def apply_palette(body, palette, covering=None, labelled_head=None):
    image = base_colour_image(body)
    width, height = image.size
    pixels = np.array(image.pixels[:], np.float32).reshape(height, width, 4)
    srgb = pixels[..., :3]
    mesh = covering or body
    parts = face_parts(body)
    if covering:
        parts = transferred_parts(body, parts, covering)
    if labelled_head is not None:
        parts = with_labelled_face(parts, labelled_head)
    masks, covered = region_masks(mesh, parts, srgb)
    head_faces = [face for part in HEAD_PARTS for face in parts[part]]
    head = uv_mask(mesh, head_faces, srgb.shape[:2]) if head_faces else np.zeros(srgb.shape[:2], bool)
    kept = face_features(masks.get('skin', np.zeros_like(head)), head)
    masks = {name: mask & ~kept for name, mask in masks.items()}
    linear = srgb_to_linear(srgb)
    for name, mask in masks.items():
        if name in KEPT_REGIONS:
            continue
        painted = PAINTED_AS.get(name, name)
        target = srgb_to_linear(hex_to_srgb(palette['regions'][painted]))
        shade_range = SHADE_RANGES.get(painted, SHADE_RANGE)
        materials = material_masks(linear, mask, MATERIALS[name]) if name in MATERIALS else [mask]
        for material in materials:
            if material.any():
                recolour(linear, material, target, shade_range)
        if name in GUTTER_REGIONS:
            linear[dilated(mask, GUTTER) & ~covered] = target
    pixels[..., :3] = linear_to_srgb(np.clip(linear, 0, 1))
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    paint_roughness(body, masks)
    regions = {name: sample_points(mask) for name, mask in masks.items() if name not in PAINTED_AS}
    return {'width': width, 'height': height, 'regions': {k: v for k, v in regions.items() if v}}
