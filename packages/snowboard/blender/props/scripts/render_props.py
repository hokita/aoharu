import math
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy
from mathutils import Vector

from props.build import build_props, reset_scene

out = pathlib.Path(sys.argv[sys.argv.index('--') + 1])
reset_scene()
spruce, spruce_far, kicker, net, pole = build_props()
spruce_far.location = (-7, 6, 0)
kicker.scale = (5, 6, 1.2)
kicker.location = (5, 2, 0)
net.location = (-3.5, 0, 0)
pole.location = (-2.2, -1, 0)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 900
scene.render.resolution_y = 600
scene.world = bpy.data.worlds.new('sky')
scene.world.color = (0.55, 0.65, 0.85)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 4
sun.rotation_euler = (math.radians(55), 0, math.radians(30))
scene.collection.objects.link(sun)
camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
camera.location = (3, -15, 4.5)
camera.rotation_euler = (Vector((1.5, 0, 2.5)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
scene.collection.objects.link(camera)
scene.camera = camera
scene.render.filepath = str(out / 'props.png')
bpy.ops.render.render(write_still=True)
