import bpy

from .head_neck import drop_neck_mark
from .part_skin import skin_parts
from .skin import reskin


def import_garments(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    imported = [obj for obj in bpy.data.objects if obj not in before]
    parts = {}
    for obj in imported:
        if obj.type == 'MESH':
            world = obj.matrix_world.copy()
            obj.parent = None
            obj.data.transform(world)
            obj.matrix_world.identity()
            parts[obj.name] = obj
        else:
            bpy.data.objects.remove(obj)
    return parts


def dress(rig, body, path):
    shown = rig.data.pose_position
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    try:
        parts = import_garments(path)
        reskin(rig, body)
        skin_parts(rig, parts, body)
        for part in parts.values():
            drop_neck_mark(part)
        bpy.data.objects.remove(body)
    finally:
        rig.data.pose_position = shown
    return parts
