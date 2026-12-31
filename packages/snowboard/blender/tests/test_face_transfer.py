import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.face_transfer import nearest_colours

RED = (1.0, 0.0, 0.0)
BLUE = (0.0, 0.0, 1.0)
GREEN = (0.0, 1.0, 0.0)
FACING_FRONT = Matrix.Rotation(np.pi / 2, 4, 'X')


def painted(name, left, right, planes):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    for depth, (low, high) in planes:
        made = bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5, matrix=Matrix.Translation((0, depth, 0)) @ FACING_FRONT, calc_uvs=True)
        for face in {f for v in made['verts'] for f in v.link_faces}:
            for loop in face.loops:
                loop[uv].uv.x = low + (high - low) * loop[uv].uv.x
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    image = bpy.data.images.new(name, 4, 4)
    pixels = np.ones((4, 4, 4), np.float32)
    pixels[:, :2, :3] = left
    pixels[:, 2:, :3] = right
    image.pixels.foreach_set(pixels.ravel())
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    texture = material.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    material.node_tree.links.new(texture.outputs['Color'], material.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


class NearestColours(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_each_point_takes_the_texel_of_the_surface_under_it(self):
        source = painted('source', RED, BLUE, [(0.0, (0.0, 1.0))])
        colours = nearest_colours(source, np.array([[-0.25, -0.004, 0.1], [0.25, -0.004, -0.1]]))
        np.testing.assert_allclose(colours, [RED, BLUE], atol=1e-6)

    def test_the_closest_surface_wins_over_one_behind_it(self):
        source = painted('source', RED, GREEN, [(0.0, (0.0, 0.5)), (0.03, (0.5, 1.0))])
        colours = nearest_colours(source, np.array([[0.0, 0.012, 0.0], [0.0, 0.02, 0.0]]))
        np.testing.assert_allclose(colours, [RED, GREEN], atol=1e-6)


if __name__ == '__main__':
    unittest.main()
