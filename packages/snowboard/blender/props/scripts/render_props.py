import math
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy
from mathutils import Vector

from props.build import build_props, reset_scene
from props.paint import solid_material

SKY = (0.42, 0.58, 0.86, 1.0)


def add_ground(scene):
    bpy.ops.mesh.primitive_plane_add(size=80)
    ground = bpy.context.active_object
    ground.data.materials.append(solid_material('ground', 'e9eef6'))


def add_sky(scene):
    scene.world = bpy.data.worlds.new('sky')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = SKY
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8


def add_camera(scene, location, target):
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    camera.location = location
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(camera)
    scene.camera = camera


out = pathlib.Path(sys.argv[sys.argv.index('--') + 1])
reset_scene()
spruce, spruce_far, kicker, net, pole, larch, larch_far, rock, box, rail = build_props()
larch.location = (-4.5, 7, 0)
larch_far.hide_render = True
rock.location = (2.6, -1.5, 0)
spruce.location = (-1.5, 4, 0)
spruce_far.location = (-7, 6, 0)
kicker.scale = (5, 6, 1.2)
kicker.location = (5, 2, 0)
net.location = (-4.5, -2, 0)
pole.location = (1.6, -3, 0)
box.location = (-1.2, -4, 0)
rail.location = (0.4, -4.5, 0)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 900
scene.render.resolution_y = 600
scene.view_settings.view_transform = 'Standard'
add_ground(scene)
add_sky(scene)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3.5
sun.rotation_euler = (math.radians(55), 0, math.radians(30))
scene.collection.objects.link(sun)
add_camera(scene, (3, -15, 4.5), (0.5, 0, 2.2))
scene.render.filepath = str(out / 'props.png')
bpy.ops.render.render(write_still=True)
add_camera(scene, (-1.0, -6.5, 1.6), (-3.0, 1.5, 1.6))
scene.render.filepath = str(out / 'props_close.png')
bpy.ops.render.render(write_still=True)
