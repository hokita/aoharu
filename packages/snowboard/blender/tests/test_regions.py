import unittest

import bpy
import numpy as np

from common.scene import reset_scene
from meshy_rider.regions import absorb_specks, above_tips, closed_selection, cut_faces, face_labels, head_faces

HAIR = '#25272D'
SKIN = '#DDB0A1'


def srgb(code):
    return [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]


def two_quads():
    mesh = bpy.data.meshes.new('head')
    verts = [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1), (2, 0, 0), (2, 0, 1)]
    mesh.from_pydata(verts, [], [(0, 1, 2, 3), (1, 4, 5, 2)])
    uv = mesh.uv_layers.new().data
    for loop, coord in zip(mesh.loops, [(0.05, 0.1), (0.45, 0.1), (0.45, 0.9), (0.05, 0.9),
                                        (0.55, 0.1), (0.95, 0.1), (0.95, 0.9), (0.55, 0.9)]):
        uv[loop.index].uv = coord
    obj = bpy.data.objects.new('head', mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def half_and_half():
    image = np.zeros((2, 4, 3), np.float32)
    image[:, :2] = srgb(HAIR)
    image[:, 2:] = srgb(SKIN)
    return image


PALETTE = {'hair': HAIR, 'skin': SKIN}


class FaceLabelsTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.head = two_quads()

    def test_each_face_takes_the_palette_name_of_its_texture(self):
        self.assertEqual(face_labels(self.head, half_and_half(), PALETTE), {0: 'hair', 1: 'skin'})

    def test_a_single_colour_texture_labels_every_face_alike(self):
        skin_only = np.tile(np.array(srgb(SKIN), np.float32), (2, 4, 1))
        self.assertEqual(face_labels(self.head, skin_only, PALETTE), {0: 'skin', 1: 'skin'})


class CutFacesTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.head = two_quads()
        self.hair = cut_faces(self.head, [0], 'hair')

    def test_the_cut_keeps_only_the_chosen_faces(self):
        self.assertEqual((len(self.hair.data.polygons), len(self.hair.data.vertices)), (1, 4))

    def test_the_source_is_unchanged(self):
        self.assertEqual(len(self.head.data.polygons), 2)


def strip(count, split_at=None):
    verts, faces = [], []
    for i in range(count):
        if i == 0 or i == split_at:
            verts += [(i, 0, 0), (i, 0, 1)]
        base = len(verts) - 2
        verts += [(i + 1, 0, 0), (i + 1, 0, 1)]
        faces.append((base, base + 2, base + 3, base + 1))
    mesh = bpy.data.meshes.new('strip')
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new('strip', mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


class ClosedSelectionTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_a_one_face_gap_is_filled(self):
        self.assertEqual(closed_selection(strip(7), [0, 1, 2, 4, 5, 6], 1), [0, 1, 2, 3, 4, 5, 6])

    def test_the_gap_is_filled_across_a_uv_seam(self):
        self.assertEqual(closed_selection(strip(7, split_at=3), [0, 1, 2, 4, 5, 6], 1), [0, 1, 2, 3, 4, 5, 6])

    def test_the_selection_does_not_grow_past_its_ends(self):
        self.assertEqual(closed_selection(strip(7), [2, 3, 4], 1), [2, 3, 4])

    def test_only_the_largest_island_is_kept(self):
        self.assertEqual(closed_selection(strip(9), [0, 1, 2, 3, 7], 1), [0, 1, 2, 3])


def column(count):
    verts = [(x, 0, z) for z in range(count + 1) for x in (0, 1)]
    faces = [(2 * z, 2 * z + 1, 2 * z + 3, 2 * z + 2) for z in range(count)]
    mesh = bpy.data.meshes.new('column')
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new('column', mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


class AboveTipsTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.column = column(5)

    def test_faces_below_the_lowest_tips_are_dropped(self):
        labels = {0: 'hair', 1: 'tips', 2: 'tips', 3: 'hair', 4: 'hair'}
        self.assertEqual(above_tips(self.column, labels, 0), [1, 2, 3, 4])

    def test_without_tips_nothing_is_dropped(self):
        self.assertEqual(above_tips(self.column, {0: 'hair', 1: 'hair'}, 5), [0, 1])

    def test_the_floor_is_a_percentile_of_the_tip_heights(self):
        labels = {0: 'tips', 1: 'tips', 2: 'tips', 3: 'tips', 4: 'hair'}
        self.assertEqual(above_tips(self.column, labels, 50), [2, 3, 4])


class HeadFacesTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.head = two_quads()
        head = self.head.vertex_groups.new(name='mixamorig:Head')
        spine = self.head.vertex_groups.new(name='mixamorig:Spine2')
        head.add([0, 3], 1.0, 'REPLACE')
        head.add([1, 2], 0.3, 'REPLACE')
        spine.add([1, 2], 0.7, 'REPLACE')
        spine.add([4, 5], 1.0, 'REPLACE')

    def test_only_faces_weighted_mostly_to_the_head_are_kept(self):
        self.assertEqual(head_faces(self.head), [0])


def strip_with_a_collapsed_face():
    verts = [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1), (1, 0, 0), (1, 0, 0), (2, 0, 0), (2, 0, 1)]
    faces = [(0, 1, 2, 3), (1, 4, 5), (1, 6, 7, 2)]
    mesh = bpy.data.meshes.new('collapsed')
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new('collapsed', mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


class CollapsedFaceTest(unittest.TestCase):
    def test_a_zero_area_face_keeps_its_place(self):
        reset_scene()
        self.assertEqual(closed_selection(strip_with_a_collapsed_face(), [0, 1, 2], 1), [0, 1, 2])


class AbsorbSpecksTest(unittest.TestCase):
    def test_an_island_small_beside_its_parts_main_island_joins_the_part_around_it(self):
        reset_scene()
        assignment = {0: 'jacket', 1: 'jacket', 2: 'hair', 3: 'jacket', 4: 'jacket', 5: 'jacket', 6: 'hair', 7: 'hair', 8: 'hair'}
        self.assertEqual(absorb_specks(strip(9), assignment, 0.5), {**assignment, 2: 'jacket'})

    def test_large_parts_stay(self):
        reset_scene()
        assignment = {0: 'hair', 1: 'hair', 2: 'hair', 3: 'jacket', 4: 'jacket', 5: 'jacket', 6: 'jacket'}
        self.assertEqual(absorb_specks(strip(7), assignment, 0.5), assignment)
