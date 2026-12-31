import math
from contextlib import contextmanager

import bpy
import numpy as np

from .garment_uv import PACK_MARGIN
from .retopo import world_tree

COLOUR_SAMPLES = 1
OCCLUSION_SAMPLES = 64
OCCLUSION_REACH = 0.03
SRGB_KINDS = {'DIFFUSE'}
PAST_HIT = 1e-6
LEAST_LIFT = 0.0002
PASSES = {'DIFFUSE': {'pass_filter': {'COLOR'}}, 'NORMAL': {'normal_space': 'TANGENT'}}


def ensure_material(obj):
    if not obj.data.materials:
        material = bpy.data.materials.new(obj.name)
        material.use_nodes = True
        obj.data.materials.append(material)
    return obj.data.materials


def new_image(name, kind, size):
    image = bpy.data.images.new(name, size, size)
    if kind not in SRGB_KINDS:
        image.colorspace_settings.name = 'Non-Color'
    return image


def select(objects, active):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = active


def bake_margin(size):
    return math.ceil(PACK_MARGIN * size / 2) + 1


def bake(target, objects, kind, image, samples, **settings):
    scene = bpy.context.scene
    engine = scene.render.engine
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    margin = bake_margin(image.size[0])
    scene.render.bake.margin = margin
    nodes = []
    for material in ensure_material(target):
        node = material.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        material.node_tree.nodes.active = node
        nodes.append((material, node))
    select(objects, target)
    try:
        bpy.ops.object.bake(type=kind, margin=margin, **settings)
    finally:
        scene.render.engine = engine
        for material, node in nodes:
            material.node_tree.nodes.remove(node)
    image.pack()
    return image


def first_surface_facing_back(tree, point, normal, reach):
    travelled = 0.0
    while travelled < reach:
        hit, facing, _, distance = tree.ray_cast(point + normal * travelled, normal, reach - travelled)
        if hit is None:
            return reach
        travelled += distance
        if facing.dot(normal) < 0:
            return travelled
        travelled += PAST_HIT
    return reach


def free_space(target, source, reach):
    tree = world_tree(source)
    to_world = target.matrix_world
    turn = to_world.to_3x3().inverted().transposed()
    target.data.update()
    return np.array([
        first_surface_facing_back(tree, to_world @ vert.co, (turn @ vert.normal).normalized(), reach)
        for vert in target.data.vertices
    ])


def bake_cage(target, source, reach):
    lift = np.clip(free_space(target, source, reach) / 2, LEAST_LIFT, reach)
    cage = bpy.data.objects.new(f'{target.name}_cage', target.data.copy())
    cage.matrix_world = target.matrix_world
    bpy.context.scene.collection.objects.link(cage)
    to_world = target.matrix_world
    to_local = to_world.inverted()
    turn = to_world.to_3x3().inverted().transposed()
    for vert, height in zip(cage.data.vertices, lift):
        vert.co = to_local @ (to_world @ vert.co + (turn @ vert.normal).normalized() * height)
    return cage


def bake_from(source, target, kind, size, reach):
    image = new_image(f'{target.name}_{kind.lower()}', kind, size)
    settings = bpy.context.scene.render.bake
    cage = bake_cage(target, source, reach)
    settings.use_selected_to_active = True
    settings.use_cage = True
    settings.cage_object = cage
    settings.max_ray_distance = reach * 2
    try:
        return bake(target, [source, target], kind, image, COLOUR_SAMPLES, **PASSES.get(kind, {}))
    finally:
        settings.use_selected_to_active = False
        settings.use_cage = False
        settings.cage_object = None
        mesh = cage.data
        bpy.data.objects.remove(cage)
        bpy.data.meshes.remove(mesh)


@contextmanager
def rendering_only(objects):
    kept = {obj.name for obj in objects}
    hidden = [obj for obj in bpy.context.scene.objects if obj.name not in kept and not obj.hide_render]
    for obj in hidden:
        obj.hide_render = True
    try:
        yield
    finally:
        for obj in hidden:
            obj.hide_render = False


@contextmanager
def plain_surface(obj):
    worn = list(obj.data.materials)
    plain = bpy.data.materials.new(f'{obj.name}_plain')
    plain.use_nodes = True
    obj.data.materials.clear()
    for _ in worn or [plain]:
        obj.data.materials.append(plain)
    try:
        yield
    finally:
        obj.data.materials.clear()
        for material in worn:
            obj.data.materials.append(material)
        bpy.data.materials.remove(plain)


@contextmanager
def occlusion_reach(reach):
    scene = bpy.context.scene
    worn = scene.world
    world = bpy.data.worlds.new('occlusion_reach')
    world.light_settings.distance = reach
    scene.world = world
    try:
        yield
    finally:
        scene.world = worn
        bpy.data.worlds.remove(world)


def bake_occlusion(target, occluders, size, samples=OCCLUSION_SAMPLES, reach=OCCLUSION_REACH):
    image = new_image(f'{target.name}_occlusion', 'AO', size)
    bpy.context.scene.render.bake.use_selected_to_active = False
    with rendering_only([target, *occluders]), plain_surface(target), occlusion_reach(reach):
        return bake(target, [target], 'AO', image, samples)


def channel(image, size):
    copy = image.copy()
    if tuple(copy.size) != (size, size):
        copy.scale(size, size)
    values = np.array(copy.pixels[:], np.float32).reshape(size, size, 4)[..., 0]
    bpy.data.images.remove(copy)
    return values


def pack_orm(name, occlusion, roughness, size):
    pixels = np.zeros((size, size, 4), np.float32)
    pixels[..., 0] = channel(occlusion, size)
    pixels[..., 1] = channel(roughness, size)
    pixels[..., 3] = 1
    image = bpy.data.images.new(name, size, size)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image
