import bmesh
import bpy
from mathutils import Matrix, Vector

from .mesh import decimate, triangle_count

SEAM_MERGE_DISTANCE = 1e-5
DETAIL_REACH = 0.01
BAKE_MARGIN = 8
REDUCE_PASSES = 4


def bounds(obj):
    points = [obj.matrix_world @ v.co for v in obj.data.vertices]
    return Vector(min(p[i] for p in points) for i in range(3)), Vector(max(p[i] for p in points) for i in range(3))


def register(source, target):
    low, high = bounds(source)
    want_low, want_high = bounds(target)
    scale = (want_high.z - want_low.z) / (high.z - low.z)
    offset = (want_low + want_high) / 2 - (low + high) / 2 * scale
    offset.z = want_low.z - low.z * scale
    source.data.transform(Matrix.Translation(offset) @ Matrix.Scale(scale, 4) @ source.matrix_world)
    source.matrix_world = Matrix.Identity(4)


def merge_seams(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=SEAM_MERGE_DISTANCE)
    bm.to_mesh(obj.data)
    bm.free()


def reduce(obj, target):
    for _ in range(REDUCE_PASSES):
        if triangle_count(obj) <= target:
            return
        decimate(obj, target)
    raise RuntimeError(f'{obj.name} stayed at {triangle_count(obj)} triangles, over {target}')


def normal_texture_node(material):
    nodes, links = material.node_tree.nodes, material.node_tree.links
    normal_map = next((node for node in nodes if node.type == 'NORMAL_MAP'), None)
    if normal_map is None:
        normal_map = nodes.new('ShaderNodeNormalMap')
        links.new(normal_map.outputs['Normal'], nodes['Principled BSDF'].inputs['Normal'])
    if normal_map.inputs['Color'].links:
        return normal_map.inputs['Color'].links[0].from_node
    texture = nodes.new('ShaderNodeTexImage')
    links.new(texture.outputs['Color'], normal_map.inputs['Color'])
    return texture


def bake_detail(high, low, size, reach=DETAIL_REACH):
    scene = bpy.context.scene
    engine = scene.render.engine
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 1
    bake = scene.render.bake
    bake.use_selected_to_active = True
    bake.cage_extrusion = reach
    bake.max_ray_distance = reach * 2
    image = bpy.data.images.new(f'{low.name}_detail_normal', size, size)
    image.colorspace_settings.name = 'Non-Color'
    material = low.data.materials[0]
    target = material.node_tree.nodes.new('ShaderNodeTexImage')
    target.image = image
    material.node_tree.nodes.active = target
    bpy.ops.object.select_all(action='DESELECT')
    high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    try:
        bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', margin=BAKE_MARGIN)
    finally:
        scene.render.engine = engine
        bake.use_selected_to_active = False
        material.node_tree.nodes.remove(target)
    image.pack()
    normal_texture_node(material).image = image
    return image


def import_mesh(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    imported = [obj for obj in bpy.data.objects if obj not in before]
    mesh = max((obj for obj in imported if obj.type == 'MESH'), key=lambda obj: len(obj.data.vertices))
    world = mesh.matrix_world.copy()
    for obj in imported:
        if obj is not mesh:
            bpy.data.objects.remove(obj)
    mesh.parent = None
    mesh.matrix_world = world
    return mesh, imported


def swap_body(rig, body, path):
    prepared, _ = import_mesh(path)
    data = prepared.data
    data.transform(body.matrix_world.inverted() @ prepared.matrix_world)
    old = body.data
    body.data = data
    bpy.data.objects.remove(prepared)
    bpy.data.meshes.remove(old)
    body.vertex_groups.clear()


def prepare_source_mesh(original, rigged, out, triangles, detail_size):
    target, _ = import_mesh(rigged)
    high, _ = import_mesh(original)
    register(high, target)
    merge_seams(high)
    low = high.copy()
    low.data = high.data.copy()
    low.data.materials[0] = high.data.materials[0].copy()
    bpy.context.scene.collection.objects.link(low)
    reduce(low, triangles)
    bake_detail(high, low, detail_size)
    for obj in [o for o in bpy.data.objects if o is not low]:
        bpy.data.objects.remove(obj)
    bpy.ops.object.select_all(action='DESELECT')
    low.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True, export_image_format='AUTO')
    return low
