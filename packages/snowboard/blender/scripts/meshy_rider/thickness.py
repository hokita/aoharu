import bmesh
from mathutils import Vector
from mathutils.kdtree import KDTree

from .regions import SEAM_WELD, position_key
from .seams import averaged_normals


def edge_key(first, second):
    return frozenset((position_key(first), position_key(second)))


def open_edges(obj):
    vertices = obj.data.vertices
    uses = {}
    for face in obj.data.polygons:
        for a, b in face.edge_keys:
            key = edge_key(vertices[a].co, vertices[b].co)
            uses[key] = uses.get(key, 0) + 1
    return {key for key, count in uses.items() if count == 1 and len(key) == 2}


def seam_edges(outer, inner):
    return open_edges(outer) & open_edges(inner)


def reshade(obj, edit):
    edit.to_mesh(obj.data)
    edit.free()
    mesh = obj.data
    if 'custom_normal' in mesh.attributes:
        mesh.attributes.remove(mesh.attributes['custom_normal'])
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    mesh.normals_split_custom_set(averaged_normals(mesh))


def shared_normals(edit):
    totals = {}
    for vert in edit.verts:
        key = position_key(vert.co)
        totals[key] = totals.get(key, Vector()) + vert.normal
    return {vert: totals[position_key(vert.co)].normalized() for vert in edit.verts}


def point_tree(points, scale):
    tree = KDTree(len(points))
    for index, key in enumerate(points):
        tree.insert([value * scale for value in key], index)
    tree.balance()
    return tree


def edges_on(edit, keys):
    return [edge for edge in edit.edges if edge.is_boundary and edge_key(*(v.co for v in edge.verts)) in keys]


def rim_quad(edit, edge, inner, uv):
    face = edge.link_faces[0]
    loop = next(loop for loop in face.loops if loop.edge == edge)
    first, second = loop.vert, loop.link_loop_next.vert
    corners = [second, first, inner[first], inner[second]]
    uvs = [loop.link_loop_next[uv].uv, loop[uv].uv, loop[uv].uv, loop.link_loop_next[uv].uv]
    rim = edit.faces.new(corners, face)
    for corner, coordinate in zip(rim.loops, uvs):
        corner[uv].uv = coordinate
    return rim


def thicken_openings(obj, openings, thickness, reach):
    edit = bmesh.new()
    edit.from_mesh(obj.data)
    edges = edges_on(edit, openings)
    if not edges:
        edit.free()
        return
    edit.normal_update()
    tree = point_tree([position_key(v.co) for edge in edges for v in edge.verts], SEAM_WELD)
    near = [face for face in edit.faces if tree.find(face.calc_center_median())[2] <= reach]
    normals = shared_normals(edit)
    copied = bmesh.ops.duplicate(edit, geom=near)
    inner = {source: copied['vert_map'][source] for source in {vert for face in near for vert in face.verts}}
    for source, copy in inner.items():
        copy.co = source.co - normals[source] * thickness
    bmesh.ops.reverse_faces(edit, faces=[geom for geom in copied['geom'] if isinstance(geom, bmesh.types.BMFace)])
    uv = edit.loops.layers.uv.active
    for edge in edges:
        if all(vert in inner for vert in edge.verts):
            rim_quad(edit, edge, inner, uv)
    reshade(obj, edit)


def copy_vertex(edit, vert, deform):
    copy = edit.verts.new(vert.co)
    for group, weight in vert[deform].items():
        copy[deform][group] = weight
    return copy


def pinned_points(obj, seam):
    return {point for key in open_edges(obj) - seam for point in key}


def add_lip(obj, seam, offset, falloff):
    pinned = pinned_points(obj, seam)
    edit = bmesh.new()
    edit.from_mesh(obj.data)
    deform = edit.verts.layers.deform.verify()
    edges = edges_on(edit, seam)
    if not edges:
        edit.free()
        return
    edit.normal_update()
    normals = shared_normals(edit)
    on_seam = {vert for edge in edges for vert in edge.verts}
    by_position = {}
    for vert in on_seam:
        key = position_key(vert.co)
        if key not in by_position:
            by_position[key] = copy_vertex(edit, vert, deform)
    copies = {vert: by_position[position_key(vert.co)] for vert in on_seam}
    uv = edit.loops.layers.uv.active
    for edge in edges:
        rim_quad(edit, edge, copies, uv)
    tree = point_tree([position_key(vert.co) for vert in on_seam], SEAM_WELD)
    for vert, normal in normals.items():
        distance = tree.find(vert.co)[2]
        if distance < falloff and position_key(vert.co) not in pinned:
            vert.co += normal * offset * (1 - distance / falloff)
    reshade(obj, edit)
