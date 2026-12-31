import bmesh
import bpy
from mathutils.bvhtree import BVHTree

from .mesh import decimate

SMOOTH_LAMBDA = 0.5
SNAP_REACH = 0.03
FACING = 0.3
PRE_TRIANGLES = 300_000


def select_only(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply_modifier(obj, modifier):
    select_only(obj)
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def surface_copy(obj):
    copy = obj.copy()
    copy.data = obj.data.copy()
    bpy.context.scene.collection.objects.link(copy)
    return copy


def quad_retopo(obj, quads, smoothing, relax_steps=0, pre_triangles=PRE_TRIANGLES):
    if len(obj.data.polygons) > pre_triangles:
        decimate(obj, pre_triangles)
    reference = surface_copy(obj)
    try:
        if smoothing:
            smooth = obj.modifiers.new('smooth', 'LAPLACIANSMOOTH')
            smooth.iterations = smoothing
            smooth.lambda_factor = SMOOTH_LAMBDA
            smooth.use_volume_preserve = True
            apply_modifier(obj, smooth)
        select_only(obj)
        result = bpy.ops.object.quadriflow_remesh(
            target_faces=quads, use_preserve_sharp=True, use_preserve_boundary=True,
            use_mesh_symmetry=False, smooth_normals=False, seed=0,
        )
        if result != {'FINISHED'}:
            raise RuntimeError(f'QuadriFlow could not remesh {obj.name}')
        snap_to_surface(obj, reference, SNAP_REACH)
        if relax_steps:
            relax_boundary(obj, reference, relax_steps)
    finally:
        bpy.data.objects.remove(reference)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True


def world_tree(reference):
    surface = bmesh.new()
    surface.from_mesh(reference.data)
    surface.transform(reference.matrix_world)
    surface.normal_update()
    tree = BVHTree.FromBMesh(surface)
    surface.free()
    return tree


def facing_point(tree, point, normal, reach):
    nearest, facing, _, _ = tree.find_nearest(point)
    if nearest is None or facing.dot(normal) > FACING:
        return nearest
    for step in (reach / 4, reach / 2, reach):
        hits = [hit for hit in tree.find_nearest_range(point, step) if hit[1].dot(normal) > FACING]
        if hits:
            return min(hits, key=lambda hit: hit[3])[0]
    return nearest


def snap_to_surface(obj, reference, reach):
    tree = world_tree(reference)
    to_world = obj.matrix_world
    to_local = to_world.inverted()
    turn = to_world.to_3x3().inverted().transposed()
    obj.data.update()
    for vert in obj.data.vertices:
        point = facing_point(tree, to_world @ vert.co, (turn @ vert.normal).normalized(), reach)
        if point is not None:
            vert.co = to_local @ point
    obj.data.update()


def relax_boundary(obj, reference, steps):
    surface = bmesh.new()
    surface.from_mesh(reference.data)
    surface.transform(reference.matrix_world)
    tree = BVHTree.FromBMesh(surface)
    to_local = obj.matrix_world.inverted()
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    rim = [v for v in bm.verts if v.is_boundary]
    for _ in range(steps):
        moved = {}
        for vert in rim:
            along = [e.other_vert(vert) for e in vert.link_edges if e.is_boundary]
            if len(along) == 2:
                moved[vert] = (vert.co * 2 + along[0].co + along[1].co) / 4
        for vert, point in moved.items():
            hit = tree.find_nearest(obj.matrix_world @ point)[0]
            vert.co = to_local @ hit if hit is not None else point
    bm.to_mesh(obj.data)
    bm.free()
    surface.free()
