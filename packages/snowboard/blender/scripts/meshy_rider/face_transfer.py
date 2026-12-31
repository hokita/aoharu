import numpy as np
from mathutils.bvhtree import BVHTree

from .uv import base_colour_image


def loop_triangles(mesh):
    mesh.calc_loop_triangles()
    count = len(mesh.loop_triangles)
    verts = np.empty(count * 3, np.int32)
    loops = np.empty(count * 3, np.int32)
    mesh.loop_triangles.foreach_get('vertices', verts)
    mesh.loop_triangles.foreach_get('loops', loops)
    return verts.reshape(count, 3), loops.reshape(count, 3)


def world_positions(obj):
    local = np.empty(len(obj.data.vertices) * 3, np.float64)
    obj.data.vertices.foreach_get('co', local)
    local = local.reshape(-1, 3)
    world = np.array(obj.matrix_world)
    return local @ world[:3, :3].T + world[:3, 3]


def barycentric(points, a, b, c):
    ab, ac, ap = b - a, c - a, points - a
    d00 = (ab * ab).sum(1)
    d01 = (ab * ac).sum(1)
    d11 = (ac * ac).sum(1)
    d20 = (ap * ab).sum(1)
    d21 = (ap * ac).sum(1)
    denominator = d00 * d11 - d01 * d01
    v = (d11 * d20 - d01 * d21) / denominator
    w = (d00 * d21 - d01 * d20) / denominator
    return np.stack([1 - v - w, v, w], 1)


def nearest_colours(source, points):
    mesh = source.data
    positions = world_positions(source)
    triangles, corners = loop_triangles(mesh)
    tree = BVHTree.FromPolygons(positions.tolist(), triangles.tolist())
    hits, chosen = np.empty((len(points), 3)), np.empty(len(points), np.int64)
    for index, point in enumerate(points):
        hit, _, triangle, _ = tree.find_nearest(point)
        hits[index], chosen[index] = hit, triangle
    weights = barycentric(hits, *(positions[triangles[chosen, k]] for k in range(3)))
    uvs = np.empty(len(mesh.loops) * 2, np.float64)
    mesh.uv_layers.active.data.foreach_get('uv', uvs)
    uvs = uvs.reshape(-1, 2)
    spots = np.einsum('nk,nkj->nj', weights, uvs[corners[chosen]])
    image = base_colour_image(source)
    width, height = image.size
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)
    columns = ((spots[:, 0] % 1) * width).astype(int).clip(0, width - 1)
    rows = ((spots[:, 1] % 1) * height).astype(int).clip(0, height - 1)
    return pixels[rows, columns, :3]
