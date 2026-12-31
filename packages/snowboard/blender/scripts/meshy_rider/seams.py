import bmesh
from mathutils import Vector
from mathutils.kdtree import KDTree

SAME_SPOT = 1e-5
SAME_WEIGHT = 1e-4


def vertex_normals(mesh):
    totals = [Vector() for _ in mesh.vertices]
    for loop, normal in zip(mesh.loops, mesh.corner_normals):
        totals[loop.vertex_index] += Vector(normal.vector)
    return [total.normalized() for total in totals]


def same_weights(first, second, deform):
    a, b = dict(first[deform]), dict(second[deform])
    return all(abs(a.get(group, 0.0) - b.get(group, 0.0)) <= SAME_WEIGHT for group in a.keys() | b.keys())


def join_seams(obj):
    mesh = obj.data
    normals = vertex_normals(mesh)
    stored = KDTree(len(mesh.vertices))
    for vert in mesh.vertices:
        stored.insert(vert.co, vert.index)
    stored.balance()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    deform = bm.verts.layers.deform.verify()
    doubles = bmesh.ops.find_doubles(bm, verts=bm.verts, dist=SAME_SPOT)['targetmap']
    kept = {vert: target for vert, target in doubles.items() if same_weights(vert, target, deform)}
    bmesh.ops.weld_verts(bm, targetmap=kept)
    bm.to_mesh(mesh)
    bm.free()
    mesh.normals_split_custom_set_from_vertices([normals[stored.find(vert.co)[1]] for vert in mesh.vertices])
