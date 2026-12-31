import bpy
from mathutils import Matrix

TRIANGLE_TARGET = 18_000
TEXTURE_LIMIT = 1024
SHARP_LIMIT = 2048
SOFT_LIMIT = 256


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


def decimate(obj, target=TRIANGLE_TARGET, only=None):
    count = triangle_count(obj)
    if count <= target:
        return
    modifier = obj.modifiers.new('decimate', 'DECIMATE')
    modifier.ratio = target / count
    modifier.use_collapse_triangulate = True
    if only is not None:
        group = obj.vertex_groups.new(name='only')
        group.add(sorted(only), 1.0, 'REPLACE')
        modifier.vertex_group = group.name
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    if only is not None:
        obj.vertex_groups.remove(obj.vertex_groups['only'])


def marked_verts(obj, name):
    index = obj.vertex_groups[name].index
    return {v.index for v in obj.data.vertices if any(g.group == index and g.weight > 0.5 for g in v.groups)}


def kept_triangles(obj, verts):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons if all(v in verts for v in p.vertices))


def decimate_keeping(obj, target, kept, share):
    mark = obj.vertex_groups.new(name='kept')
    mark.add(sorted({v for p in obj.data.polygons if kept[p.index] for v in p.vertices}), 1.0, 'REPLACE')
    held = marked_verts(obj, 'kept')
    hair_target = round(target * (1 - share))
    decimate(obj, hair_target + kept_triangles(obj, held), set(range(len(obj.data.vertices))) - held)
    decimate(obj, target, marked_verts(obj, 'kept'))
    obj.vertex_groups.remove(obj.vertex_groups['kept'])


def shrink_textures(limit=TEXTURE_LIMIT, sharp=None, soft=None):
    for image in bpy.data.images:
        width, height = image.size
        cap = SHARP_LIMIT if image == sharp else SOFT_LIMIT if image == soft else limit
        if max(width, height) > cap:
            scale = cap / max(width, height)
            image.scale(round(width * scale), round(height * scale))
