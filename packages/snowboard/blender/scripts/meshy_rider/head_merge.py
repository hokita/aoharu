import bpy


def joined(first, second, name):
    leading = len(first.data.polygons)
    bpy.ops.object.select_all(action='DESELECT')
    first.select_set(True)
    second.select_set(True)
    bpy.context.view_layer.objects.active = first
    bpy.ops.object.join()
    first.name = name
    first.data.name = name
    return first, leading
