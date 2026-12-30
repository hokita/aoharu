import math
import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from common.scene import reset_scene
from meshy_rider.seams import smooth_seams

MAP_SIZE = 32
CREASE = math.radians(30)
FLAT = (0.5, 0.5, 1.0, 1.0)


def normal_mapped_material():
    image = bpy.data.images.new('normal', MAP_SIZE, MAP_SIZE)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(FLAT * MAP_SIZE * MAP_SIZE)
    image.pack()
    material = bpy.data.materials.new('Material_0')
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = image
    normal_map = nodes.new('ShaderNodeNormalMap')
    links.new(texture.outputs['Color'], normal_map.inputs['Color'])
    links.new(normal_map.outputs['Normal'], nodes['Principled BSDF'].inputs['Normal'])
    return material


def creased_body(smooth=True):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    rise = math.tan(CREASE)
    for side, (u_low, u_high) in ((-1, (0.05, 0.45)), (1, (0.55, 0.95))):
        corners = [(0, 0, 0), (0, 1, 0), (side, 1, rise), (side, 0, rise)]
        face = bm.faces.new([bm.verts.new(c) for c in corners])
        face.normal_update()
        if face.normal.z < 0:
            face.normal_flip()
        face.smooth = smooth
        for loop in face.loops:
            x, y = abs(loop.vert.co.x), loop.vert.co.y
            loop[uv_layer].uv = (u_low + (u_high - u_low) * (x if side > 0 else 1 - x), 0.05 + 0.9 * y)
    mesh = bpy.data.meshes.new('body')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(normal_mapped_material())
    body = bpy.data.objects.new('body', mesh)
    bpy.context.scene.collection.objects.link(body)
    return body


def corner_normals_at(body, point):
    mesh = body.data
    return [
        Vector(mesh.corner_normals[loop.index].vector)
        for loop in mesh.loops
        if (mesh.vertices[loop.vertex_index].co - Vector(point)).length < 1e-6
    ]


def map_tilt_at(body, u, v):
    nodes = body.data.materials[0].node_tree.nodes
    image = next(n for n in nodes if n.type == 'NORMAL_MAP').inputs['Color'].links[0].from_node.image
    width, height = image.size
    pixels = np.array(image.pixels[:], np.float32).reshape(height, width, 4)
    texel = pixels[int(v * height), int(u * width), :3] * 2 - 1
    return math.degrees(math.acos(min(1.0, texel[2] / np.linalg.norm(texel))))


class SmoothSeamsTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.body = creased_body()
        smooth_seams(self.body)

    def test_copies_of_a_point_on_the_seam_share_one_normal(self):
        first, second = corner_normals_at(self.body, (0, 0, 0))[:2]
        self.assertGreater(first.dot(second), 0.9999)

    def test_the_normal_map_keeps_the_crease_where_the_vertex_normals_were_smoothed(self):
        self.assertGreater(map_tilt_at(self.body, 0.57, 0.5), 5.0)

    def test_the_normal_map_stays_flat_away_from_the_seam(self):
        self.assertLess(map_tilt_at(self.body, 0.93, 0.5), 3.0)

    def test_smooths_faces_that_were_shaded_flat(self):
        reset_scene()
        body = creased_body(smooth=False)
        smooth_seams(body)
        first, second = corner_normals_at(body, (0, 0, 0))[:2]
        self.assertGreater(first.dot(second), 0.9999)
        self.assertTrue(all(face.use_smooth for face in body.data.polygons))

    def test_leaves_only_the_body(self):
        self.assertEqual([o.name for o in bpy.data.objects], ['body'])


if __name__ == '__main__':
    unittest.main()
