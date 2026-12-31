import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.parts import (
    clean_labels,
    garment_of,
    keep_largest,
    lift_above_hem,
    open_label,
    smooth_labels,
    bake_sources,
    split_by_label,
)

JACKET_BLUE = np.array([0.44, 0.58, 0.67])
TEAL_TIPS = np.array([0.21, 0.49, 0.6])
DARK = np.array([0.16, 0.176, 0.204])


def chain(count):
    return [[j for j in (i - 1, i + 1) if 0 <= j < count] for i in range(count)]


def grid(width, height):
    def index(x, y):
        return y * width + x

    return [
        [index(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= x + dx < width and 0 <= y + dy < height]
        for y in range(height)
        for x in range(width)
    ]


class GarmentRules(unittest.TestCase):
    def test_painted_regions_name_their_garment(self):
        self.assertEqual(garment_of('skin', 'mixamorig:Head', JACKET_BLUE), 'head')
        self.assertEqual(garment_of('hair', 'mixamorig:Head', DARK), 'head')
        self.assertEqual(garment_of('jacket', 'mixamorig:LeftArm', JACKET_BLUE), 'jacket')
        self.assertEqual(garment_of('pants', 'mixamorig:LeftLeg', DARK), 'pants')
        self.assertEqual(garment_of('boots', 'mixamorig:LeftFoot', DARK), 'boots')
        self.assertEqual(garment_of('gloves', 'mixamorig:LeftHand', DARK), 'gloves')

    def test_dark_strips_on_the_upper_body_are_jacket_zips_and_tabs(self):
        self.assertEqual(garment_of('pants', 'mixamorig:Spine1', DARK), 'jacket')
        self.assertEqual(garment_of('gloves', 'mixamorig:LeftArm', DARK), 'jacket')

    def test_saturated_teal_by_the_head_is_hair_even_where_painted_as_jacket(self):
        self.assertEqual(garment_of('jacket', 'mixamorig:Neck', TEAL_TIPS), 'head')

    def test_unpainted_faces_fall_back_to_hue_then_nearest_bone(self):
        self.assertEqual(garment_of(None, 'mixamorig:Hips', JACKET_BLUE), 'jacket')
        self.assertEqual(garment_of(None, 'mixamorig:LeftHand', DARK), 'gloves')
        self.assertEqual(garment_of(None, 'mixamorig:LeftToeBase', DARK), 'boots')
        self.assertEqual(garment_of(None, 'mixamorig:LeftUpLeg', DARK), 'pants')
        self.assertEqual(garment_of(None, 'mixamorig:Neck', DARK), 'head')
        self.assertEqual(garment_of(None, 'mixamorig:Spine2', DARK), 'jacket')


class LabelCleanup(unittest.TestCase):
    def test_smoothing_absorbs_a_lone_face_into_its_neighbours(self):
        neighbours = grid(5, 5)
        labels = np.array(['jacket'] * 25, object)
        labels[12] = 'pants'
        cleaned = smooth_labels(labels, neighbours, passes=2)
        self.assertEqual(cleaned[12], 'jacket')

    def test_opening_removes_a_thin_strip_but_keeps_a_wide_region(self):
        neighbours = grid(12, 12)
        labels = np.array(['jacket'] * 144, object)
        for y in range(12):
            labels[y * 12 + 2] = 'pants'
        for y in range(12):
            for x in range(6, 12):
                labels[y * 12 + x] = 'pants'
        opened = open_label(labels, neighbours, 'pants', steps=2)
        self.assertTrue(all(opened[y * 12 + 2] == 'jacket' for y in range(12)))
        self.assertTrue(all(opened[y * 12 + 9] == 'pants' for y in range(12)))

    def test_only_the_largest_islands_keep_their_label(self):
        neighbours = chain(12)
        labels = np.array(['jacket'] * 12, object)
        labels[[0, 1, 2, 3, 4]] = 'gloves'
        labels[[8]] = 'gloves'
        centres = np.array([[i, 0.0, 0.0] for i in range(12)], float)
        kept = keep_largest(labels, neighbours, centres, 'gloves', keep=1)
        self.assertEqual(list(kept[:5]), ['gloves'] * 5)
        self.assertEqual(kept[8], 'jacket')

    def test_a_stray_island_is_relabelled_through_to_its_middle(self):
        neighbours = chain(12)
        labels = np.array(['jacket'] * 6 + ['gloves'] * 6, object)
        labels[[0, 1, 2]] = 'gloves'
        centres = np.array([[i, 0.0, 0.0] for i in range(12)], float)
        kept = keep_largest(labels, neighbours, centres, 'gloves', keep=1)
        self.assertEqual(list(kept[:6]), ['jacket'] * 6)

    def test_a_loose_stray_piece_joins_the_garment_it_lies_on(self):
        neighbours = chain(8) + [[9], [8]]
        labels = np.array(['jacket'] * 4 + ['boots'] * 4 + ['jacket'] * 2, object)
        centres = np.array([[0, 0, 1.0 - 0.1 * i] for i in range(8)] + [[0, 0, 0.2], [0, 0, 0.21]], float)
        kept = keep_largest(labels, neighbours, centres, 'jacket', keep=1)
        self.assertEqual(list(kept[8:]), ['boots', 'boots'])

    def test_pants_faces_above_the_jacket_hem_join_the_jacket(self):
        centres = np.array([[0.0, -0.1, z] for z in (0.80, 0.85, 0.95, 1.05, 1.10)])
        labels = np.array(['pants', 'pants', 'jacket', 'pants', 'jacket'], object)
        torso = np.ones(5, bool)
        lifted = lift_above_hem(labels, centres, torso, hips=np.zeros(3), margin=0.015)
        self.assertEqual(list(lifted), ['pants', 'pants', 'jacket', 'jacket', 'jacket'])


class CleanLabels(unittest.TestCase):
    def test_noise_goes_and_a_stray_glove_island_joins_its_surroundings(self):
        width = 20
        neighbours = grid(width, width)
        centres = np.array([[x * 0.01, -0.1, 1.0 + y * 0.01] for y in range(width) for x in range(width)])
        labels = np.array(['jacket'] * width * width, object)
        for y in range(10):
            for x in range(width):
                labels[y * width + x] = 'pants'
        labels[15 * width + 5] = 'pants'
        labels[[17 * width + 15, 17 * width + 16]] = 'gloves'
        for y in range(8):
            for x in range(8):
                labels[y * width + x] = 'gloves'
        spine = np.zeros(width * width, bool)
        cleaned = clean_labels(labels, neighbours, centres, spine, hips=np.zeros(3))
        self.assertEqual(cleaned[15 * width + 5], 'jacket')
        self.assertEqual(cleaned[17 * width + 15], 'jacket')
        self.assertEqual(cleaned[0], 'gloves')
        self.assertEqual(cleaned[5 * width + 14], 'pants')


def grid_object():
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=4, y_segments=4, size=1, matrix=Matrix.Identity(4))
    mesh = bpy.data.meshes.new('source')
    bm.to_mesh(mesh)
    bm.free()
    source = bpy.data.objects.new('source', mesh)
    bpy.context.scene.collection.objects.link(source)
    return source


TWO_GARMENTS = np.array(['jacket'] * 8 + ['pants'] * 8, object)


class SplitByLabel(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_each_garment_bakes_from_its_own_faces_and_a_seam_ring(self):
        sources = bake_sources(grid_object(), TWO_GARMENTS, grid(4, 4), rings=1)
        self.assertEqual(sorted(sources), ['jacket', 'pants'])
        self.assertEqual(sources['jacket'].name, 'jacket_source')
        self.assertEqual(len(sources['jacket'].data.polygons), 12)
        self.assertEqual(len(sources['pants'].data.polygons), 12)

    def test_each_garment_becomes_its_own_object_with_its_faces(self):
        source = grid_object()
        labels = TWO_GARMENTS
        parts = split_by_label(source, labels)
        self.assertEqual(sorted(parts), ['jacket', 'pants'])
        self.assertEqual(len(parts['jacket'].data.polygons), 8)
        self.assertEqual(len(parts['pants'].data.polygons), 8)


if __name__ == '__main__':
    unittest.main()
