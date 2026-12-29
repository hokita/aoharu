import math

import bpy
from mathutils import Vector

from .materials import hex_to_linear

VIEWS = {
    'front': 0.0,
    'three_quarter': -35.0,
    'side': 90.0,
    'back': 180.0,
}
TARGET = Vector((0.0, 0.0, 0.84))
STANCE_VIEW = 40.0
OUTLINE_WIDTH = 0.0035


def base_colour_socket(material):
    bsdf = material.node_tree.nodes['Principled BSDF']
    return bsdf.inputs['Base Color']


def toon(material):
    tree = material.node_tree
    source = base_colour_socket(material)
    colour = source.links[0].from_socket if source.links else None
    flat_colour = list(source.default_value)
    for node in [n for n in tree.nodes if n.type != 'TEX_IMAGE']:
        tree.nodes.remove(node)
    diffuse = tree.nodes.new('ShaderNodeBsdfDiffuse')
    to_rgb = tree.nodes.new('ShaderNodeShaderToRGB')
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    ramp.color_ramp.elements[0].color = (0.62, 0.64, 0.72, 1.0)
    ramp.color_ramp.elements[1].position = 0.18
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    multiply = tree.nodes.new('ShaderNodeMix')
    multiply.data_type = 'RGBA'
    multiply.blend_type = 'MULTIPLY'
    multiply.inputs['Factor'].default_value = 1.0
    emission = tree.nodes.new('ShaderNodeEmission')
    output = tree.nodes.new('ShaderNodeOutputMaterial')
    tree.links.new(diffuse.outputs['BSDF'], to_rgb.inputs['Shader'])
    tree.links.new(to_rgb.outputs['Color'], ramp.inputs['Fac'])
    tree.links.new(ramp.outputs['Color'], multiply.inputs['A'])
    if colour is None:
        multiply.inputs['B'].default_value = flat_colour
    else:
        tree.links.new(colour, multiply.inputs['B'])
    tree.links.new(multiply.outputs['Result'], emission.inputs['Color'])
    tree.links.new(emission.outputs['Emission'], output.inputs['Surface'])


def outline_material():
    material = bpy.data.materials.new('outline')
    material.use_nodes = True
    material.use_backface_culling = True
    tree = material.node_tree
    tree.nodes.remove(tree.nodes['Principled BSDF'])
    emission = tree.nodes.new('ShaderNodeEmission')
    emission.inputs['Color'].default_value = hex_to_linear('#1b2230')
    tree.links.new(emission.outputs['Emission'], tree.nodes['Material Output'].inputs['Surface'])
    return material


def add_outlines():
    outline = outline_material()
    for obj in [o for o in bpy.data.objects if o.type == 'MESH']:
        obj.data.materials.append(outline)
        modifier = obj.modifiers.new('outline', 'SOLIDIFY')
        modifier.thickness = -OUTLINE_WIDTH
        modifier.offset = 1.0
        modifier.use_flip_normals = True
        modifier.use_rim = False
        modifier.material_offset = len(obj.data.materials) - 1


def setup_scene(resolution):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = resolution
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('studio')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = hex_to_linear('#c9ccd3')
    scene.world = world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(50), 0.0, math.radians(-30))
    scene.collection.objects.link(sun)
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 1.95
    scene.collection.objects.link(camera)
    scene.camera = camera
    return camera


def aim(camera, azimuth_degrees):
    azimuth = math.radians(azimuth_degrees)
    offset = Vector((math.sin(azimuth), -math.cos(azimuth), 0.12)) * 6.0
    camera.location = TARGET + offset
    camera.rotation_euler = (-offset).to_track_quat('-Z', 'Y').to_euler()


def shoot(camera, path, azimuth):
    aim(camera, azimuth)
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def render_views(directory, resolution=(768, 1024)):
    for material in list(bpy.data.materials):
        if material.users and material.use_nodes:
            toon(material)
    add_outlines()
    camera = setup_scene(resolution)
    rig = bpy.data.objects['rig']
    rig.data.pose_position = 'REST'
    for name, azimuth in VIEWS.items():
        shoot(camera, directory / f'{name}.png', azimuth)
    rig.data.pose_position = 'POSE'
    shoot(camera, directory / 'stance.png', STANCE_VIEW)
