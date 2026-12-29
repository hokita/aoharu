import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from .orient import normalising_matrix

TRIANGLE_TARGET = 18_000
TEXTURE_LIMIT = 1024
FRAGMENT_SHARE = 0.01
MERGE_DISTANCE = 1e-5


def import_meshes(path):
    bpy.ops.import_scene.gltf(filepath=str(path))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for obj in meshes:
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.data.transform(world)
        obj.matrix_world = Matrix.Identity(4)
    for obj in [o for o in bpy.context.scene.objects if o.type != 'MESH']:
        bpy.data.objects.remove(obj)
    return meshes


def join(meshes):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    body.name = body.data.name = 'rider'
    return body


def components(bm):
    seen, found = set(), []
    for start in bm.verts:
        if start in seen:
            continue
        stack, piece = [start], [start]
        seen.add(start)
        while stack:
            for edge in stack.pop().link_edges:
                for other in edge.verts:
                    if other not in seen:
                        seen.add(other)
                        stack.append(other)
                        piece.append(other)
        found.append(piece)
    return found


def clean(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=MERGE_DISTANCE)
    minimum = FRAGMENT_SHARE * len(bm.verts)
    fragments = [v for piece in components(bm) if len(piece) < minimum for v in piece]
    bmesh.ops.delete(bm, geom=fragments, context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()


def place(obj):
    points = np.array([v.co for v in obj.data.vertices])
    obj.data.transform(Matrix(normalising_matrix(points).tolist()))


def triangle_count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def decimate(obj, target=TRIANGLE_TARGET):
    count = triangle_count(obj)
    if count <= target:
        return
    modifier = obj.modifiers.new('decimate', 'DECIMATE')
    modifier.ratio = target / count
    modifier.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def shrink_textures(limit=TEXTURE_LIMIT):
    for image in bpy.data.images:
        width, height = image.size
        if max(width, height) > limit:
            scale = limit / max(width, height)
            image.scale(round(width * scale), round(height * scale))


def prepare_body(path):
    body = join(import_meshes(path))
    clean(body)
    place(body)
    decimate(body)
    shrink_textures()
    for polygon in body.data.polygons:
        polygon.use_smooth = True
    return body
