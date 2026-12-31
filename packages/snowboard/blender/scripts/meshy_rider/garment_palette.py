from collections import Counter

from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform, intersect_point_tri_2d
from mathutils.kdtree import KDTree

from .garments import triangulated
from .uv import base_colour_image

CANDIDATES = 32


def texel_to_uv(x, y, width, height):
    return Vector(((x + 0.5) / width, 1 - (y + 0.5) / height))


def uv_to_texel(uv, width, height):
    x = min(max(int(uv.x % 1 * width), 0), width - 1)
    y = min(max(int((1 - uv.y % 1) * height), 0), height - 1)
    return [x, y]


class UvLookup:
    def __init__(self, obj):
        self.mesh = triangulated(obj)
        layer = self.mesh.loops.layers.uv.active
        self.triangles = [([l[layer].uv.copy() for l in f.loops], [l.vert.co.copy() for l in f.loops]) for f in self.mesh.faces]
        self.tree = KDTree(len(self.triangles))
        for index, (uvs, _) in enumerate(self.triangles):
            self.tree.insert(((uvs[0] + uvs[1] + uvs[2]) / 3).to_3d(), index)
        self.tree.balance()

    def surface_point(self, uv):
        for _, index, _ in self.tree.find_n(uv.to_3d(), CANDIDATES):
            uvs, points = self.triangles[index]
            if intersect_point_tri_2d(uv, *uvs):
                return barycentric_transform(uv.to_3d(), *(u.to_3d() for u in uvs), *points)
        return None


class SurfaceLookup:
    def __init__(self, parts):
        self.parts = []
        for name, obj in parts.items():
            mesh = triangulated(obj)
            image = base_colour_image(obj)
            self.parts.append((name, mesh, BVHTree.FromBMesh(mesh), mesh.loops.layers.uv.active, image.size))

    def texel(self, point):
        hits = [(part, tree.find_nearest(point)) for part in self.parts for tree in [part[2]]]
        (name, mesh, _, layer, (width, height)), (location, _, index, _) = min(hits, key=lambda hit: hit[1][3])
        loops = mesh.faces[index].loops
        uv = barycentric_transform(location, *(l.vert.co for l in loops), *(l[layer].uv.to_3d() for l in loops))
        return name, uv_to_texel(uv, width, height), (width, height)


def garment_samples(body, parts, samples):
    uv_lookup = UvLookup(body)
    surface = SurfaceLookup(parts)
    width, height = samples['width'], samples['height']
    moved = {}
    for region, points in samples['regions'].items():
        landed = []
        for x, y in points:
            point = uv_lookup.surface_point(texel_to_uv(x, y, width, height))
            if point is not None:
                landed.append(surface.texel(point))
        if not landed:
            continue
        material = Counter(name for name, _, _ in landed).most_common(1)[0][0]
        size = next(size for name, _, size in landed if name == material)
        moved[region] = {
            'material': material,
            'width': size[0],
            'height': size[1],
            'points': [texel for name, texel, _ in landed if name == material],
        }
    return moved
