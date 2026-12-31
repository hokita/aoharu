import math

import bmesh
import bpy

ANGLE_LIMIT = math.radians(60)
HAIR_ANGLE_LIMIT = math.radians(66)
PACK_MARGIN = 0.006
HEAD_PACK_MARGIN = 0.001
UV_MATCH = 1e-6


def edit(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT')


def select_faces(obj, chosen):
    bm = bmesh.from_edit_mesh(obj.data)
    for face in bm.faces:
        face.select = chosen(face)
    bmesh.update_edit_mesh(obj.data)


def smart_project(angle):
    bpy.ops.uv.smart_project(angle_limit=angle, island_margin=0.0, area_weight=0.0, scale_to_bounds=False)


def pack(margin=PACK_MARGIN):
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(
        rotate=True, rotate_method='ANY', shape_method='CONCAVE', margin_method='FRACTION', margin=margin, scale=True,
    )


def unwrap_garment(obj):
    edit(obj)
    bpy.ops.mesh.select_all(action='SELECT')
    smart_project(ANGLE_LIMIT)
    bpy.ops.uv.average_islands_scale()
    pack()
    bpy.ops.object.mode_set(mode='OBJECT')


def shares_uvs(edge, uv_layer):
    first, second = edge.link_faces
    for vert in edge.verts:
        a = next(loop[uv_layer].uv for loop in first.loops if loop.vert == vert)
        b = next(loop[uv_layer].uv for loop in second.loops if loop.vert == vert)
        if (a - b).length > UV_MATCH:
            return False
    return True


def uv_islands(bm, uv_layer):
    parent = {face.index: face.index for face in bm.faces}

    def root(index):
        while parent[index] != index:
            parent[index] = parent[parent[index]]
            index = parent[index]
        return index

    for edge in bm.edges:
        if len(edge.link_faces) == 2 and shares_uvs(edge, uv_layer):
            parent[root(edge.link_faces[0].index)] = root(edge.link_faces[1].index)
    islands = {}
    for face in bm.faces:
        islands.setdefault(root(face.index), []).append(face)
    return list(islands.values())


def scale_islands(obj, chosen, factor):
    bm = bmesh.from_edit_mesh(obj.data)
    uv_layer = bm.loops.layers.uv.active
    for island in uv_islands(bm, uv_layer):
        if sum(1 for face in island if face.index in chosen) * 2 <= len(island):
            continue
        loops = [loop for face in island for loop in face.loops]
        centre = sum((loop[uv_layer].uv for loop in loops), start=loops[0][uv_layer].uv * 0) / len(loops)
        for loop in loops:
            loop[uv_layer].uv = centre + (loop[uv_layer].uv - centre) * factor
    bmesh.update_edit_mesh(obj.data)


def largest_piece(bm, chosen):
    unseen = set(chosen)
    largest = set()
    faces = {face.index: face for face in bm.faces}
    while unseen:
        piece = {unseen.pop()}
        stack = list(piece)
        while stack:
            for edge in faces[stack.pop()].edges:
                for other in edge.link_faces:
                    if other.index in unseen:
                        unseen.discard(other.index)
                        piece.add(other.index)
                        stack.append(other.index)
        largest = max(largest, piece, key=len)
    return largest


def unwrap_head(obj, skin, face_scale):
    edit(obj)
    bm = bmesh.from_edit_mesh(obj.data)
    for edge in bm.edges:
        edge.seam = len({face.index in skin for face in edge.link_faces}) > 1
    face = largest_piece(bm, skin)
    bmesh.update_edit_mesh(obj.data)
    select_faces(obj, lambda polygon: polygon.index not in face)
    smart_project(HAIR_ANGLE_LIMIT)
    select_faces(obj, lambda polygon: polygon.index in face)
    bpy.ops.uv.unwrap(method='CONFORMAL', margin=0.0)
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    scale_islands(obj, skin, face_scale)
    pack(HEAD_PACK_MARGIN)
    bpy.ops.object.mode_set(mode='OBJECT')
