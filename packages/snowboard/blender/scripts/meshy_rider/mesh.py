import bpy
from mathutils import Matrix

TRIANGLE_TARGET = 18_000
TEXTURE_LIMIT = 1024
SHARP_LIMIT = 2048
SOFT_LIMIT = 512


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
    return bpy.context.view_layer.objects.active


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


def shrink_textures(limit=TEXTURE_LIMIT, sharp=None, soft=None):
    for image in bpy.data.images:
        width, height = image.size
        cap = SHARP_LIMIT if image == sharp else SOFT_LIMIT if image == soft else limit
        if max(width, height) > cap:
            scale = cap / max(width, height)
            image.scale(round(width * scale), round(height * scale))
