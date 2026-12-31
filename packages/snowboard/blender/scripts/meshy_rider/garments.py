import bmesh
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

from .palette import face_parts, region_masks
from .parts import clean_labels, garment_of
from .uv import base_colour_image

SPINE_BONES = ('Hips', 'Spine', 'Spine1', 'Spine2')


def face_neighbours(obj):
    neighbours = [[] for _ in obj.data.polygons]
    owners = {}
    for polygon in obj.data.polygons:
        for key in polygon.edge_keys:
            owners.setdefault(key, []).append(polygon.index)
    for faces in owners.values():
        for face in faces:
            neighbours[face].extend(other for other in faces if other != face)
    return neighbours


def face_centres(obj):
    return np.array([(obj.matrix_world @ p.center)[:] for p in obj.data.polygons])


def triangulated(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.transform(obj.matrix_world)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    return bm


def face_samples(high, body, masks, pixels):
    surface = triangulated(body)
    uv_layer = surface.loops.layers.uv.active
    tree = BVHTree.FromBMesh(surface)
    height, width = pixels.shape[:2]
    regions, colours = [], []
    for centre in face_centres(high):
        point, _, index, _ = tree.find_nearest(centre)
        loops = surface.faces[index].loops
        uv = barycentric_transform(point, *(l.vert.co for l in loops), *(l[uv_layer].uv.to_3d() for l in loops))
        x = min(int((uv.x % 1) * width), width - 1)
        y = min(int((uv.y % 1) * height), height - 1)
        regions.append(next((name for name, mask in masks.items() if mask[y, x]), None))
        colours.append(pixels[y, x, :3])
    surface.free()
    return regions, np.array(colours)


def nearest_bones(centres, rig):
    world = rig.matrix_world
    bones = [(b.name, np.array((world @ b.head_local)[:]), np.array((world @ b.tail_local)[:])) for b in rig.data.bones if b.use_deform]
    distances = []
    for _, head, tail in bones:
        span = tail - head
        along = np.clip(((centres - head) @ span) / max(span @ span, 1e-12), 0, 1)
        distances.append(np.linalg.norm(centres - (head + along[:, None] * span), axis=1))
    return [bones[i][0] for i in np.argmin(np.array(distances), axis=0)]


def base_pixels(body):
    image = base_colour_image(body)
    width, height = image.size
    return np.array(image.pixels[:], np.float32).reshape(height, width, 4)[..., :3]


def garment_regions(body):
    pixels = base_pixels(body)
    masks, _ = region_masks(body, face_parts(body), pixels)
    return masks, pixels


def label_garments(high, body, rig, masks, pixels):
    regions, colours = face_samples(high, body, masks, pixels)
    centres = face_centres(high)
    bones = nearest_bones(centres, rig)
    labels = np.array([garment_of(r, b, c) for r, b, c in zip(regions, bones, colours)], object)
    spine = np.array([b.endswith(SPINE_BONES) for b in bones])
    hips = next(np.array((rig.matrix_world @ b.head_local)[:]) for b in rig.data.bones if b.name.endswith('Hips'))
    return clean_labels(labels, face_neighbours(high), centres, spine, hips)
