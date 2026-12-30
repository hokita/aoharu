import math

import bpy
from mathutils import Vector

SEAM_ANGLE = math.radians(120)
POINT_DECIMALS = 5
BAKE_MARGIN = 4
RAY_REACH = 0.002


def loops_by_point(mesh):
    points = {}
    for loop in mesh.loops:
        co = mesh.vertices[loop.vertex_index].co
        points.setdefault(tuple(round(c, POINT_DECIMALS) for c in co), []).append(loop.index)
    return points.values()


def averaged_normals(mesh):
    normals = [Vector(corner.vector) for corner in mesh.corner_normals]
    smoothed = list(normals)
    limit = math.cos(SEAM_ANGLE)
    for loops in loops_by_point(mesh):
        for index in loops:
            near = [normals[other] for other in loops if normals[index].dot(normals[other]) >= limit]
            smoothed[index] = sum(near, Vector()).normalized()
    return smoothed


def normal_map_texture(material):
    for node in material.node_tree.nodes:
        if node.type == 'NORMAL_MAP' and node.inputs['Color'].links:
            return node.inputs['Color'].links[0].from_node
    return None


def bake_normal_map(source, body):
    scene = bpy.context.scene
    engine = scene.render.engine
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 1
    bake = scene.render.bake
    bake.use_selected_to_active = True
    bake.cage_extrusion = RAY_REACH
    bake.max_ray_distance = RAY_REACH * 2
    bpy.ops.object.select_all(action='DESELECT')
    source.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    try:
        for material in body.data.materials:
            texture = normal_map_texture(material)
            if texture is None:
                continue
            width, height = texture.image.size
            image = bpy.data.images.new(f'{texture.image.name}_smoothed', width, height)
            image.colorspace_settings.name = 'Non-Color'
            target = material.node_tree.nodes.new('ShaderNodeTexImage')
            target.image = image
            material.node_tree.nodes.active = target
            bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', margin=BAKE_MARGIN)
            material.node_tree.nodes.remove(target)
            image.pack()
            texture.image = image
    finally:
        scene.render.engine = engine
        bake.use_selected_to_active = False


def smooth_seams(body):
    rig = body.find_armature()
    pose = rig.data.pose_position if rig else None
    if rig:
        rig.data.pose_position = 'REST'
    source = body.copy()
    source.data = body.data.copy()
    bpy.context.scene.collection.objects.link(source)
    try:
        mesh = body.data
        normals = averaged_normals(mesh)
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
        mesh.normals_split_custom_set(normals)
        bake_normal_map(source, body)
    finally:
        copy = source.data
        bpy.data.objects.remove(source)
        bpy.data.meshes.remove(copy)
        if rig:
            rig.data.pose_position = pose
