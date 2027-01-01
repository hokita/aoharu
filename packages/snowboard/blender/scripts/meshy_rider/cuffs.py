import bmesh
import numpy as np
from mathutils.kdtree import KDTree

from .palette import LUMA, dilated, eroded, linear_to_srgb, srgb_to_linear
from .uv import uv_mask

OPENING_REACH = 0.04
SLEEVE_SPAN = 0.12
RIM_BAND = 0.012
STRAP_SHADE = (0.9, 1.1)
DARK_SHARE = 0.5
SPECKLE_CLOSE = 2


def world_points(obj):
    return [obj.matrix_world @ vertex.co for vertex in obj.data.vertices]


def point_tree(points):
    tree = KDTree(len(points))
    for index, point in enumerate(points):
        tree.insert(point, index)
    tree.balance()
    return tree


def boundary_indices(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    found = [vertex.index for vertex in bm.verts if vertex.is_boundary]
    bm.free()
    return found


def opening_ring(jacket, gloves):
    glove = point_tree(world_points(gloves))
    points = world_points(jacket)
    return [points[index] for index in boundary_indices(jacket) if glove.find(points[index])[2] < OPENING_REACH]


def ring_distances(jacket, ring):
    tree = point_tree(ring)
    world = jacket.matrix_world
    return np.array([tree.find(world @ face.center)[2] for face in jacket.data.polygons])


def sleeve_faces(jacket, distances):
    near = distances < SLEEVE_SPAN
    touching = {}
    for face in jacket.data.polygons:
        if near[face.index]:
            for vertex in face.vertices:
                touching.setdefault(vertex, []).append(face.index)
    reached = set(np.flatnonzero(near & (distances < RIM_BAND)).tolist())
    frontier = list(reached)
    while frontier:
        for vertex in jacket.data.polygons[frontier.pop()].vertices:
            for other in touching[vertex]:
                if other not in reached:
                    reached.add(other)
                    frontier.append(other)
    return [jacket.data.polygons[index] for index in sorted(reached)]


def clean_cuffs(jacket, image, gloves):
    ring = opening_ring(jacket, gloves)
    if not ring:
        return
    width, height = image.size
    shape = (height, width)
    pixels = np.array(image.pixels[:], np.float32).reshape(height, width, 4)
    linear = srgb_to_linear(pixels[..., :3])
    distances = ring_distances(jacket, ring)
    faces = sleeve_faces(jacket, distances)
    cuff = uv_mask(jacket, faces, shape)
    rim = uv_mask(jacket, [face for face in faces if distances[face.index] < RIM_BAND], shape)
    luma = linear @ LUMA
    dark = luma < float(np.median(luma[cuff])) * DARK_SHARE
    fabric = cuff & ~dark
    blotches = rim & dark
    strap = cuff & ~rim & eroded(dilated(dark, SPECKLE_CLOSE), SPECKLE_CLOSE)
    if fabric.any() and blotches.any():
        linear[blotches] = np.median(linear[fabric], axis=0)
    if strap.any():
        tone = np.median(linear[strap], axis=0)
        ratio = np.clip(luma[strap] / max(float(tone @ LUMA), 1e-6), *STRAP_SHADE)
        linear[strap] = tone[None] * ratio[:, None]
    pixels[..., :3] = linear_to_srgb(np.clip(linear, 0, 1))
    image.pixels.foreach_set(pixels.ravel())
    image.update()
