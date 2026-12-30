import math

import bpy
from mathutils import Vector

VIEWS = {
    'front': 0.0,
    'three_quarter': -35.0,
    'side': 90.0,
    'back': 180.0,
}
TARGET = Vector((0.0, 0.0, 0.84))
STANCE_VIEW = 40.0


def srgb_to_linear(channel):
    if channel <= 0.04045:
        return channel / 12.92
    return ((channel + 0.055) / 1.055) ** 2.4


def hex_to_linear(code):
    rgb = [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [srgb_to_linear(c) for c in rgb] + [1.0]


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
