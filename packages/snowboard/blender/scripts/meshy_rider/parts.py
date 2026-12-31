import bmesh
import bpy
import numpy as np

GARMENTS = ('head', 'jacket', 'gloves', 'pants', 'boots')
PAINTED = {
    'jacket': 'jacket',
    'accent': 'jacket',
    'pants': 'pants',
    'gloves': 'gloves',
    'boots': 'boots',
    'hair': 'head',
    'tips': 'head',
    'crown_tips': 'head',
    'skin': 'head',
}
TEAL_SHARE = 0.45
BLUE_SHARE = 0.25
BLUE_LIFT = 0.06
UPPER_BODY = ('Spine', 'Neck', 'Head', 'Shoulder', 'Arm')
HEM_BINS = 36
HEM_PERCENTILE = 2
SMOOTH_PASSES = 12
HEM_MARGIN = 0.015
OPENINGS = (('pants', 6), ('gloves', 3), ('boots', 3))
ISLANDS_KEPT = {'gloves': 2, 'boots': 2}


def blue_share(rgb):
    return (rgb[2] - rgb[0]) / max(float(rgb.max()), 1e-3)


def is_upper_body(bone):
    return any(part in bone for part in UPPER_BODY) and 'ForeArm' not in bone


def by_bone(bone):
    if 'Hand' in bone:
        return 'gloves'
    if 'Foot' in bone or 'Toe' in bone:
        return 'boots'
    if 'Leg' in bone:
        return 'pants'
    if 'Head' in bone or 'Neck' in bone:
        return 'head'
    return 'jacket'


def garment_of(region, bone, rgb):
    near_head = 'Head' in bone or 'Neck' in bone
    if near_head and blue_share(rgb) > TEAL_SHARE:
        return 'head'
    if region in ('pants', 'gloves') and is_upper_body(bone):
        return 'jacket'
    if region in PAINTED:
        return PAINTED[region]
    limb_end = near_head or any(part in bone for part in ('Hand', 'Foot', 'Toe'))
    if not limb_end and blue_share(rgb) > BLUE_SHARE and rgb[2] - rgb[0] > BLUE_LIFT:
        return 'jacket'
    return by_bone(bone)


def majority(labels, around, exclude=None):
    votes = {}
    for j in around:
        if labels[j] != exclude:
            votes[labels[j]] = votes.get(labels[j], 0) + 1
    return max(votes, key=votes.get) if votes else None


def smooth_labels(labels, neighbours, passes, quorum=3):
    labels = labels.copy()
    for _ in range(passes):
        changed = labels.copy()
        for i, around in enumerate(neighbours):
            votes = {}
            for j in around:
                votes[labels[j]] = votes.get(labels[j], 0) + 1
            if not votes:
                continue
            best = max(votes, key=votes.get)
            if best != labels[i] and votes[best] >= min(quorum, len(around)):
                changed[i] = best
        labels = changed
    return labels


def open_label(labels, neighbours, garment, steps):
    labels = labels.copy()
    original = labels == garment
    inside = original.copy()
    for _ in range(steps):
        rim = np.array([inside[i] and any(not inside[j] for j in around) for i, around in enumerate(neighbours)])
        inside &= ~rim
    for _ in range(steps):
        grow = np.array([original[i] and not inside[i] and any(inside[j] for j in around) for i, around in enumerate(neighbours)])
        inside |= grow
    lost = list(np.flatnonzero(original & ~inside))
    while lost:
        remaining = []
        for i in lost:
            other = majority(labels, neighbours[i], exclude=garment)
            if other is None:
                remaining.append(i)
            else:
                labels[i] = other
        if len(remaining) == len(lost):
            break
        lost = remaining
    return labels


def islands(labels, neighbours, garment):
    members = set(np.flatnonzero(labels == garment))
    found = []
    while members:
        start = members.pop()
        stack, island = [start], [start]
        while stack:
            current = stack.pop()
            for j in neighbours[current]:
                if j in members:
                    members.discard(j)
                    stack.append(j)
                    island.append(j)
        found.append(island)
    return sorted(found, key=len, reverse=True)


def keep_largest(labels, neighbours, garment, keep):
    labels = labels.copy()
    for island in islands(labels, neighbours, garment)[keep:]:
        for i in island:
            labels[i] = majority(labels, neighbours[i], exclude=garment) or 'jacket'
    return labels


def lift_above_hem(labels, centres, torso, hips, margin):
    labels = labels.copy()
    azimuth = np.degrees(np.arctan2(centres[:, 1] - hips[1], centres[:, 0] - hips[0]))
    bins = ((azimuth + 180) // (360 / HEM_BINS)).astype(int) % HEM_BINS
    hem = np.full(HEM_BINS, np.inf)
    for k in range(HEM_BINS):
        jacket = (bins == k) & (labels == 'jacket') & torso
        if jacket.any():
            hem[k] = np.percentile(centres[jacket, 2], HEM_PERCENTILE)
    steady = np.full(HEM_BINS, np.inf)
    for k in range(HEM_BINS):
        nearby = hem[[(k + d) % HEM_BINS for d in (-2, -1, 0, 1, 2)]]
        nearby = nearby[np.isfinite(nearby)]
        if len(nearby):
            steady[k] = np.median(nearby)
    above = (labels == 'pants') & torso & (centres[:, 2] > steady[bins] + margin)
    labels[above] = 'jacket'
    return labels


def clean_labels(labels, neighbours, centres, spine, hips):
    labels = smooth_labels(labels, neighbours, SMOOTH_PASSES)
    labels = lift_above_hem(labels, centres, spine, hips, HEM_MARGIN)
    for garment, steps in OPENINGS:
        labels = open_label(labels, neighbours, garment, steps)
    for garment in GARMENTS:
        labels = keep_largest(labels, neighbours, garment, ISLANDS_KEPT.get(garment, 1))
    return labels


def split_by_label(source, labels):
    parts = {}
    for garment in sorted(set(labels)):
        bm = bmesh.new()
        bm.from_mesh(source.data)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if labels[f.index] != garment], context='FACES')
        mesh = bpy.data.meshes.new(garment)
        bm.to_mesh(mesh)
        bm.free()
        for material in source.data.materials:
            mesh.materials.append(material)
        obj = bpy.data.objects.new(garment, mesh)
        obj.matrix_world = source.matrix_world.copy()
        bpy.context.scene.collection.objects.link(obj)
        parts[garment] = obj
    return parts
