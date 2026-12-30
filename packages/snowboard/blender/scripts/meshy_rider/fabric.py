from contextlib import contextmanager
from dataclasses import dataclass

import bpy
import numpy

BAKE_MARGIN = 4
MESHY_ROUGHNESS_SHARE = 0.3
AO_DISTANCE = 0.08
AO_SAMPLES = 32
CREASE_SCALE = 45.0
CREASE_DETAIL = 1.0
BUMP_DISTANCE = 0.002
GLTF_OUTPUT = 'glTF Material Output'
OCCLUSION = 'Occlusion'


@dataclass(frozen=True)
class Fabric:
    roughness: float
    relief: float


FABRICS = {
    'jacket': Fabric(0.55, 1.0),
    'pants': Fabric(0.8, 1.0),
    'gloves': Fabric(0.8, 0.6),
    'boots': Fabric(0.45, 0.3),
    'face': Fabric(0.6, 0.0),
    'hair': Fabric(0.4, 0.0),
}


def principled(material):
    return next(node for node in material.node_tree.nodes if node.type == 'BSDF_PRINCIPLED')


def output(material):
    return next(node for node in material.node_tree.nodes if node.type == 'OUTPUT_MATERIAL')


def feeding_image(socket, through):
    if not socket.links:
        return None
    node = socket.links[0].from_node
    if node.type == through:
        node = node.inputs[0].links[0].from_node if node.inputs[0].links else None
    return node.image if node is not None and node.type == 'TEX_IMAGE' else None


def orm_image(material):
    return feeding_image(principled(material).inputs['Roughness'], 'SEPARATE_COLOR')


def base_image(material):
    return feeding_image(principled(material).inputs['Base Color'], '')


def pixels(image):
    values = numpy.empty(len(image.pixels), dtype=numpy.float32)
    image.pixels.foreach_get(values)
    return values.reshape(-1, 4)


def new_image(name, size, colour):
    image = bpy.data.images.new(name, *size, float_buffer=False)
    image.colorspace_settings.name = 'Non-Color'
    image.generated_color = colour
    return image


def object_value(nodes, name):
    node = nodes.new('ShaderNodeAttribute')
    node.attribute_type = 'OBJECT'
    node.attribute_name = name
    return node.outputs['Fac']


@contextmanager
def rest_pose(rig):
    pose = rig.data.pose_position
    rig.data.pose_position = 'REST'
    try:
        yield
    finally:
        rig.data.pose_position = pose


@contextmanager
def cycles(samples):
    scene = bpy.context.scene
    engine, count = scene.render.engine, scene.cycles.samples
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    try:
        yield scene
    finally:
        scene.render.engine, scene.cycles.samples = engine, count


@contextmanager
def temporary_nodes(material):
    tree = material.node_tree
    before = set(tree.nodes)
    links = [(link.from_socket, link.to_socket) for link in tree.links]
    try:
        yield tree.nodes, tree.links
    finally:
        for node in set(tree.nodes) - before:
            tree.nodes.remove(node)
        for from_socket, to_socket in links:
            if not to_socket.is_linked:
                tree.links.new(from_socket, to_socket)


def bake(parts, material, image, kind, samples=1, **settings):
    with cycles(samples), temporary_nodes(material) as (nodes, _):
        target = nodes.new('ShaderNodeTexImage')
        target.image = image
        material.node_tree.nodes.active = target
        bpy.ops.object.select_all(action='DESELECT')
        for part in parts:
            part.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.bake(type=kind, margin=BAKE_MARGIN, use_clear=True, **settings)


def bake_roughness(parts, material, image):
    with temporary_nodes(material) as (nodes, links):
        value = object_value(nodes, 'fabric_roughness')
        meshy = orm_image(material)
        if meshy is not None:
            mix = nodes.new('ShaderNodeMix')
            mix.data_type = 'FLOAT'
            mix.inputs['Factor'].default_value = MESHY_ROUGHNESS_SHARE
            links.new(value, mix.inputs['A'])
            links.new(principled(material).inputs['Roughness'].links[0].from_socket, mix.inputs['B'])
            value = mix.outputs['Result']
        emission = nodes.new('ShaderNodeEmission')
        links.new(value, emission.inputs['Color'])
        links.new(emission.outputs['Emission'], output(material).inputs['Surface'])
        bake(parts, material, image, 'EMIT')


def crease_height(nodes, links):
    creases = nodes.new('ShaderNodeTexNoise')
    creases.inputs['Scale'].default_value = CREASE_SCALE
    creases.inputs['Detail'].default_value = CREASE_DETAIL
    links.new(nodes.new('ShaderNodeTexCoord').outputs['Object'], creases.inputs['Vector'])
    return creases.outputs['Fac']


def bake_normals(parts, material, image):
    with temporary_nodes(material) as (nodes, links):
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value = BUMP_DISTANCE
        links.new(object_value(nodes, 'fabric_relief'), bump.inputs['Strength'])
        links.new(crease_height(nodes, links), bump.inputs['Height'])
        shader = principled(material).inputs['Normal']
        if shader.links:
            links.new(shader.links[0].from_socket, bump.inputs['Normal'])
        links.new(bump.outputs['Normal'], shader)
        bake(parts, material, image, 'NORMAL', normal_space='TANGENT')


def bake_occlusion(parts, material, image):
    world = bpy.context.scene.world or bpy.data.worlds.new('bake')
    bpy.context.scene.world = world
    distance = world.light_settings.distance
    world.light_settings.distance = AO_DISTANCE
    try:
        bake(parts, material, image, 'AO', samples=AO_SAMPLES)
    finally:
        world.light_settings.distance = distance


def occlusion_group():
    group = bpy.data.node_groups.get(GLTF_OUTPUT)
    if group is None:
        group = bpy.data.node_groups.new(GLTF_OUTPUT, 'ShaderNodeTree')
        group.interface.new_socket(OCCLUSION, in_out='INPUT', socket_type='NodeSocketFloat')
    return group


def wire(material, orm, normal):
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = principled(material)
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = orm
    channels = nodes.new('ShaderNodeSeparateColor')
    links.new(texture.outputs['Color'], channels.inputs['Color'])
    links.new(channels.outputs['Green'], shader.inputs['Roughness'])
    links.new(channels.outputs['Blue'], shader.inputs['Metallic'])
    gltf = nodes.new('ShaderNodeGroup')
    gltf.node_tree = occlusion_group()
    links.new(channels.outputs['Red'], gltf.inputs[OCCLUSION])
    normal_texture = nodes.new('ShaderNodeTexImage')
    normal_texture.image = normal
    normal_map = nodes.new('ShaderNodeNormalMap')
    links.new(normal_texture.outputs['Color'], normal_map.inputs['Color'])
    links.new(normal_map.outputs['Normal'], shader.inputs['Normal'])


def finish_fabrics(rig, parts):
    meshes = list(parts.values())
    for name, part in parts.items():
        fabric = FABRICS[name]
        part['fabric_roughness'], part['fabric_relief'] = fabric.roughness, fabric.relief
    material = meshes[0].active_material
    template = orm_image(material) or base_image(material)
    size = tuple(template.size)
    metallic = pixels(orm_image(material))[:, 2] if orm_image(material) else 0.0
    rough, ao = new_image('fabric_roughness', size, (0, 0, 0, 1)), new_image('fabric_occlusion', size, (1, 1, 1, 1))
    normal = new_image('normal_fabric', size, (0.5, 0.5, 1, 1))
    with rest_pose(rig):
        bake_roughness(meshes, material, rough)
        bake_normals(meshes, material, normal)
        bake_occlusion(meshes, material, ao)
    orm = new_image('orm', size, (1, 0.5, 0, 1))
    packed = numpy.stack([pixels(ao)[:, 0], pixels(rough)[:, 0], numpy.broadcast_to(metallic, len(pixels(ao))), numpy.ones(len(pixels(ao)))], axis=1)
    orm.pixels.foreach_set(packed.astype(numpy.float32).ravel())
    for image in (orm, normal):
        image.pack()
    for image in (rough, ao):
        bpy.data.images.remove(image)
    wire(material, orm, normal)
