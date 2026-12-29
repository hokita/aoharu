import bpy
import numpy as np
from mathutils import Matrix, Vector

from rider.rig import SIDES, anatomy_joints

RESOLUTION = 0.01
TEXTURE_SIZE = 64
INFLUENCE_PER_SURFACE_RADIUS = 1.6


def segments(joints):
    spans = [('hips', 'chest_top', 0.15), ('neck', 'head', 0.05)]
    for suffix in SIDES.values():
        spans += [
            (f'shoulder.{suffix}', f'elbow.{suffix}', 0.06),
            (f'elbow.{suffix}', f'wrist.{suffix}', 0.055),
            (f'hip.{suffix}', f'knee.{suffix}', 0.07),
            (f'knee.{suffix}', f'ankle.{suffix}', 0.06),
            (f'ankle.{suffix}', f'toe.{suffix}', 0.05),
        ]
    return [(joints[a], joints[b], radius) for a, b, radius in spans]


def balls(joints):
    head_centre = (joints['head'] + joints['crown']) / 2
    hands = [(joints[f'hand_tip.{s}'] + joints[f'wrist.{s}']) / 2 for s in SIDES.values()]
    return [(head_centre, 0.12), *[(hand, 0.05) for hand in hands]]


def capsule(meta, start, end, radius):
    element = meta.elements.new(type='CAPSULE')
    axis = end - start
    element.co = (start + end) / 2
    element.size_x = axis.length / 2
    element.radius = radius * INFLUENCE_PER_SURFACE_RADIUS
    element.rotation = Vector((1, 0, 0)).rotation_difference(axis.normalized())


def mannequin_mesh():
    joints = anatomy_joints()
    meta = bpy.data.metaballs.new('mannequin')
    meta.resolution = meta.render_resolution = RESOLUTION
    for start, end, radius in segments(joints):
        capsule(meta, start, end, radius)
    for centre, radius in balls(joints):
        element = meta.elements.new(type='BALL')
        element.co, element.radius = centre, radius * INFLUENCE_PER_SURFACE_RADIUS
    holder = bpy.data.objects.new('mannequin_meta', meta)
    bpy.context.scene.collection.objects.link(holder)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(holder.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(holder)
    bpy.data.metaballs.remove(meta)
    return mesh


def stripes_image():
    rows = np.linspace(0, 1, TEXTURE_SIZE)[:, None, None]
    colours = np.where(rows < 0.5, (0.43, 0.58, 0.68, 1.0), (0.2, 0.21, 0.24, 1.0))
    pixels = np.broadcast_to(colours, (TEXTURE_SIZE, TEXTURE_SIZE, 4)).astype(np.float32)
    image = bpy.data.images.new('fixture_colour', TEXTURE_SIZE, TEXTURE_SIZE)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def textured_material():
    material = bpy.data.materials.new('fixture')
    material.use_nodes = True
    tree = material.node_tree
    texture = tree.nodes.new('ShaderNodeTexImage')
    texture.image = stripes_image()
    tree.links.new(texture.outputs['Color'], tree.nodes['Principled BSDF'].inputs['Base Color'])
    return material


def unit_cube_transform(mesh):
    points = np.array([v.co for v in mesh.vertices])
    low, high = points.min(axis=0), points.max(axis=0)
    scale = 1.0 / (high - low).max()
    return Matrix.Scale(scale, 4) @ Matrix.Translation(-Vector((low + high) / 2))


def build_fixture():
    mesh = mannequin_mesh()
    placement = unit_cube_transform(mesh)
    mesh.transform(placement)
    obj = bpy.data.objects.new('geometry_0', mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(textured_material())
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project()
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj, placement
