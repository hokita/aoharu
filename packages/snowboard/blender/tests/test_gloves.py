import unittest

import bmesh
import bpy
import numpy as np

from meshy_rider.gloves import paint_gloves
from common.scene import reset_scene

SKIN = (0.9, 0.7, 0.6, 1.0)
GLOVE = (0.1, 0.1, 0.11, 1.0)
SLEEVE = (0.35, 0.5, 0.6, 1.0)
SIZE = 32


def hand_mesh():
    reset_scene()
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    for left in (0.0, 0.5):
        verts = [bm.verts.new((left + x, y, 0)) for x, y in ((0, 0), (0.5, 0), (0.5, 1), (0, 1))]
        face = bm.faces.new(verts)
        for loop, (x, y) in zip(face.loops, ((0, 0), (0.5, 0), (0.5, 1), (0, 1))):
            loop[uv].uv = (left + x, y)
    mesh = bpy.data.meshes.new('Mesh_0')
    bm.to_mesh(mesh)
    bm.free()
    body = bpy.data.objects.new('Mesh_0', mesh)
    bpy.context.scene.collection.objects.link(body)
    body.vertex_groups.new(name='mixamorig:LeftHand').add([0, 1, 2, 3], 1.0, 'REPLACE')
    body.vertex_groups.new(name='mixamorig:LeftForeArm').add([4, 5, 6, 7], 1.0, 'REPLACE')
    image = bpy.data.images.new('base', SIZE, SIZE)
    pixels = np.zeros((SIZE, SIZE, 4), np.float32)
    pixels[:, : SIZE // 2] = SKIN
    pixels[: SIZE // 4, : SIZE // 2] = GLOVE
    pixels[:, SIZE // 2 :] = SKIN
    pixels[: SIZE // 4, SIZE // 2 :] = SLEEVE
    image.pixels.foreach_set(pixels.ravel())
    material = bpy.data.materials.new('Material_0')
    material.use_nodes = True
    texture = material.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    shader = material.node_tree.nodes['Principled BSDF']
    material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    mesh.materials.append(material)
    return body, image


def pixels_of(image):
    return np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)


class PaintGlovesTest(unittest.TestCase):
    def test_skin_on_the_hands_takes_the_glove_colour(self):
        body, image = hand_mesh()
        paint_gloves(body)
        pixels = pixels_of(image)
        self.assertTrue(np.allclose(pixels[SIZE // 2, SIZE // 8, :3], GLOVE[:3], atol=0.02))

    def test_skin_coloured_texels_off_the_hands_stay(self):
        body, image = hand_mesh()
        paint_gloves(body)
        self.assertTrue(np.allclose(pixels_of(image)[SIZE // 2, 3 * SIZE // 4, :3], SKIN[:3], atol=0.01))

    def test_a_mesh_without_hand_bones_is_left_alone(self):
        body, image = hand_mesh()
        body.vertex_groups['mixamorig:LeftHand'].name = 'mixamorig:Spine'
        before = pixels_of(image).copy()
        paint_gloves(body)
        self.assertTrue(np.array_equal(pixels_of(image), before))
