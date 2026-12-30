from collections import Counter
from dataclasses import dataclass

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

from .gloves import base_colour_image
from .mesh import join

HEAD_GROUPS = ('Head', 'HeadTop_End', 'headfront', 'Neck')
SKULL_GROUPS = ('Head', 'HeadTop_End')
COLLAR_GROUP = 'headfront'
RIM_FRONT = (-0.18, 1.575)
RIM_BACK = (0.18, 1.47)
SKIN_MIN_LUMA = 0.25
LOOSE_MAX_FACES = 15
LOOSE_Z = (1.3, 1.47)
NECK_AXIS = Vector((-0.004, 0.025))
BUST_RIM_BAND = 0.012
BUST_DROP = 0.06
BUST_SPREAD = 1.5
NECK_BLEND = (1.39, 1.43)


@dataclass(frozen=True)
class HeadPlacement:
    scale: float
    offset: tuple[float, float, float]


ATTEMPT_ONE = HeadPlacement(scale=0.13, offset=(-0.004, -0.01, 1.5115))


def group_name(body, index):
    return body.vertex_groups[index].name.split(':')[-1]


def strongest_group(body, vertex):
    if not vertex.groups:
        return None
    return group_name(body, max(vertex.groups, key=lambda g: g.weight).group)


def face_vote(body, polygon):
    totals = Counter()
    for index in polygon.vertices:
        for entry in body.data.vertices[index].groups:
            totals[group_name(body, entry.group)] += entry.weight
    return totals.most_common(1)[0][0] if totals else None


def rim_height(y):
    (front_y, front_z), (back_y, back_z) = RIM_FRONT, RIM_BACK
    t = min(max((y - front_y) / (back_y - front_y), 0.0), 1.0)
    return front_z + (back_z - front_z) * t


def above_rim(body, polygon):
    verts = body.data.vertices
    on_head = all(strongest_group(body, verts[i]) in HEAD_GROUPS for i in polygon.vertices)
    centre = body.matrix_world @ polygon.center
    return on_head and centre.z > rim_height(centre.y)


def keep_faces(obj, keep):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f)], context='FACES')
    bm.to_mesh(obj.data)
    bm.free()


def remove_helmet(body):
    marked = {p.index for p in body.data.polygons if above_rim(body, p)}
    keep_faces(body, lambda f: f.index not in marked)


def face_colours(body):
    image = base_colour_image(body)
    width, height = image.size
    pixels = np.array(image.pixels[:], np.float32).reshape(height, width, 4)
    uv = body.data.uv_layers.active.data

    def colour(polygon):
        u, v = np.mean([uv[i].uv for i in polygon.loop_indices], axis=0)
        return pixels[int(v * height) % height, int(u * width) % width, :3]

    return colour


def is_skin(rgb):
    red, _, blue = rgb
    return red > blue and float(np.mean(rgb)) > SKIN_MIN_LUMA


def old_head_faces(body):
    votes = {p.index: face_vote(body, p) for p in body.data.polygons}
    doomed = {index for index, vote in votes.items() if vote in SKULL_GROUPS}
    collar = [p for p in body.data.polygons if votes[p.index] == COLLAR_GROUP]
    if collar:
        colour = face_colours(body)
        doomed |= {p.index for p in collar if is_skin(colour(p))}
    return doomed


def islands(bm):
    seen = set()
    for start in bm.faces:
        if start in seen:
            continue
        island, stack = [], [start]
        seen.add(start)
        while stack:
            face = stack.pop()
            island.append(face)
            for neighbour in {n for e in face.edges for n in e.link_faces} - seen:
                seen.add(neighbour)
                stack.append(neighbour)
        yield island


def is_loose_piece(island):
    low, high = LOOSE_Z
    return len(island) < LOOSE_MAX_FACES and all(
        low < f.calc_center_median().z < high for f in island
    )


def remove_old_head(body):
    doomed = old_head_faces(body)
    keep_faces(body, lambda f: f.index not in doomed)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    loose = [f for island in islands(bm) if is_loose_piece(island) for f in island]
    bmesh.ops.delete(bm, geom=loose, context='FACES')
    bm.to_mesh(body.data)
    bm.free()


def nearest_rim_uv(rim_uv, point):
    return min(rim_uv, key=lambda item: (item[0] - point).length)[1]


def extend_bust(head):
    bm = bmesh.new()
    bm.from_mesh(head.data)
    uv = bm.loops.layers.uv.active
    floor = min(v.co.z for v in bm.verts) + BUST_RIM_BAND
    rim = [e for e in bm.edges if e.is_boundary and max(v.co.z for v in e.verts) < floor]
    rim_uv = [(v.co.copy(), v.link_loops[0][uv].uv.copy()) for v in {v for e in rim for v in e.verts}]
    made = bmesh.ops.extrude_edge_only(bm, edges=rim)['geom']
    for vertex in (g for g in made if isinstance(g, bmesh.types.BMVert)):
        vertex.co.xy = NECK_AXIS + (vertex.co.xy - NECK_AXIS) * BUST_SPREAD
        vertex.co.z -= BUST_DROP
    for face in (g for g in made if isinstance(g, bmesh.types.BMFace)):
        for loop in face.loops:
            loop[uv].uv = nearest_rim_uv(rim_uv, loop.vert.co)
    bm.to_mesh(head.data)
    bm.free()


def weight_head(head, rig):
    skull = head.vertex_groups.new(name=bone_named(rig, 'Head'))
    neck = head.vertex_groups.new(name=bone_named(rig, 'Neck'))
    low, high = NECK_BLEND
    for vertex in head.data.vertices:
        to_neck = min(max((high - vertex.co.z) / (high - low), 0.0), 1.0)
        skull.add([vertex.index], 1.0 - to_neck, 'REPLACE')
        neck.add([vertex.index], to_neck, 'REPLACE')


def bone_named(rig, suffix):
    return next(b.name for b in rig.data.bones if b.name.split(':')[-1] == suffix)


def import_new_meshes(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    added = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in added if o.type == 'MESH']
    for obj in meshes:
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.data.transform(world)
        obj.matrix_world = Matrix.Identity(4)
    for obj in added:
        if obj.type != 'MESH':
            bpy.data.objects.remove(obj)
    return meshes


def graft_head(rig, path, placement):
    head = join(import_new_meshes(path))
    head.name = head.data.name = 'head'
    head.data.transform(Matrix.Translation(Vector(placement.offset)) @ Matrix.Scale(placement.scale, 4))
    extend_bust(head)
    weight_head(head, rig)
    head.parent = rig
    head.modifiers.new('Armature', 'ARMATURE').object = rig
    return head
