import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.head_swap import GENERATED_LANDMARKS, face_colours, fit_head, prepare_head, similarity, skin_by_colour


def rotation(degrees):
    turn = np.radians(degrees)
    return np.array([[np.cos(turn), -np.sin(turn), 0], [np.sin(turn), np.cos(turn), 0], [0, 0, 1]])


def textured_strip(colours):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    count = len(colours)
    for index in range(count):
        made = bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.1, matrix=Matrix.Translation((index, 0, 0)))
        face = next(iter({f for v in made['verts'] for f in v.link_faces}))
        for loop in face.loops:
            loop[uv].uv = ((index + 0.25 + 0.5 * (loop.vert.co.x - index + 0.1) / 0.2) / count, 0.25 + 0.5 * (loop.vert.co.y + 0.1) / 0.2)
    mesh = bpy.data.meshes.new('strip')
    bm.to_mesh(mesh)
    bm.free()
    image = bpy.data.images.new('strip', count * 4, 4)
    pixels = np.ones((4, count * 4, 4), np.float32)
    for index, colour in enumerate(colours):
        pixels[:, index * 4:(index + 1) * 4, :3] = colour
    image.pixels.foreach_set(pixels.ravel())
    material = bpy.data.materials.new('strip')
    material.use_nodes = True
    texture = material.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    material.node_tree.links.new(texture.outputs['Color'], material.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    mesh.materials.append(material)
    obj = bpy.data.objects.new('strip', mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


class SimilarityTest(unittest.TestCase):
    def test_it_recovers_the_scale_turn_and_shift_between_two_landmark_sets(self):
        source = np.array([(-0.16, -0.51, 0.18), (0.18, -0.52, 0.18), (0.01, -0.58, -0.16)])
        target = 0.17 * source @ rotation(3).T + np.array([0.0, 0.0, 1.5])
        matrix = similarity(source, target)
        moved = np.c_[source, np.ones(3)] @ matrix.T
        np.testing.assert_allclose(moved[:, :3], target, atol=1e-9)


class SkinByColourTest(unittest.TestCase):
    def test_skin_is_told_from_hair_tips_and_lips(self):
        colours = np.array([(0.91, 0.72, 0.63), (0.85, 0.62, 0.52), (0.12, 0.12, 0.14), (0.22, 0.42, 0.55), (0.78, 0.42, 0.40)])
        self.assertEqual(skin_by_colour(colours).tolist(), [True, True, False, False, False])


class FaceColoursTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_each_face_reads_the_texture_under_its_uv_centre(self):
        strip = textured_strip([(1.0, 0.0, 0.0), (0.0, 0.0, 1.0)])
        np.testing.assert_allclose(face_colours(strip), [(1.0, 0.0, 0.0), (0.0, 0.0, 1.0)], atol=1e-3)


class FitHeadTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_the_fitted_head_reports_its_new_size(self):
        bpy.ops.mesh.primitive_cube_add(size=1.5)
        head = bpy.context.object
        source = np.array(list(GENERATED_LANDMARKS.values()))
        target = {name: tuple(0.17 * point + np.array([0.0, 0.0, 1.5])) for name, point in zip(GENERATED_LANDMARKS, source)}
        fit_head(head, target)
        np.testing.assert_allclose(tuple(head.dimensions), (0.255, 0.255, 0.255), atol=1e-4)


class PrepareHeadTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_pieces_split_along_uv_seams_are_welded_back_together(self):
        bpy.ops.mesh.primitive_cube_add(size=1.5)
        head = bpy.context.object
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.edge_split(type='EDGE')
        bpy.ops.object.mode_set(mode='OBJECT')
        self.assertEqual(len(head.data.vertices), 24)
        prepare_head(head, {name: tuple(point) for name, point in GENERATED_LANDMARKS.items()})
        self.assertEqual(len(head.data.vertices), 8)
