import unittest

import bpy
from mathutils import Vector

from common.scene import reset_scene
from meshy_rider.parts import Cut, bind_to_bone, face_faces, level_cut, split_garments, wrist_cut
from meshy_rider.regions import without_specks

UP = Vector((0, 0, 1))
DOWN = Vector((0, 0, -1))


def column(count, bone):
    verts = [(x, 0, z) for z in range(count + 1) for x in (0, 1)]
    faces = [(2 * z, 2 * z + 1, 2 * z + 3, 2 * z + 2) for z in range(count)]
    mesh = bpy.data.meshes.new('column')
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new('column', mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.vertex_groups.new(name=f'mixamorig:{bone}').add(range(len(verts)), 1.0, 'REPLACE')
    return obj


def heights(obj, faces):
    return [obj.data.polygons[index].center.z for index in faces]


class SplitGarmentsTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_a_cut_splits_the_faces_it_crosses_and_sorts_both_sides(self):
        obj = column(4, 'Spine')
        garments = split_garments(obj, [Cut('jacket', Vector((0, 0, 1.5)), UP, {'torso'})], 'pants')
        self.assertEqual(len(obj.data.polygons), 5)
        self.assertTrue(all(z > 1.5 for z in heights(obj, garments['jacket'])))
        self.assertTrue(all(z < 1.5 for z in heights(obj, garments['pants'])))

    def test_a_cut_leaves_other_body_parts_alone(self):
        obj = column(4, 'LeftLeg')
        garments = split_garments(obj, [Cut('jacket', Vector((0, 0, 1.5)), UP, {'torso'})], 'pants')
        self.assertEqual((len(obj.data.polygons), garments), (4, {'pants': [0, 1, 2, 3]}))

    def test_the_first_matching_cut_wins(self):
        obj = column(4, 'LeftLeg')
        cuts = [Cut('boots', Vector((0, 0, 1.0)), DOWN, {'legs'}), Cut('jacket', Vector((0, 0, 0.0)), UP, {'legs'})]
        self.assertEqual(split_garments(obj, cuts, 'pants'), {'boots': [0], 'jacket': [1, 2, 3]})


def strip_with_islands():
    verts, faces = [], []
    for start, count in ((0, 3), (10, 3), (20, 1)):
        for i in range(count):
            base = len(verts)
            x = start + i
            verts += [(x, 0, 0), (x + 1, 0, 0), (x + 1, 0, 1), (x, 0, 1)]
            faces.append((base, base + 1, base + 2, base + 3))
    mesh = bpy.data.meshes.new('islands')
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new('islands', mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


class WithoutSpecksTest(unittest.TestCase):
    def test_both_sides_stay_and_islands_under_the_share_go(self):
        reset_scene()
        self.assertEqual(without_specks(strip_with_islands(), list(range(7)), 0.2), [0, 1, 2, 3, 4, 5])


class CutPlacementTest(unittest.TestCase):
    def test_a_level_cut_sits_at_a_height_percentile(self):
        cut = level_cut('boots', [0.0, 1.0, 2.0, 3.0, 4.0], 50, DOWN, {'feet'})
        self.assertEqual((cut.point.z, tuple(cut.normal), cut.parts), (2.0, (0, 0, -1), {'feet'}))

    def test_a_wrist_cut_faces_down_the_forearm_at_a_percentile_of_the_hand(self):
        hand_points = [Vector((x, 0, 1)) for x in (0.6, 0.7, 0.8, 0.9, 1.0)]
        cut = wrist_cut(Vector((0, 0, 1)), Vector((0.5, 0, 1)), hand_points, 0)
        for got, expected in zip([*cut.point, *cut.normal], [0.6, 0, 1, 1, 0, 0]):
            self.assertAlmostEqual(got, expected, places=5)


class MissingRegionTest(unittest.TestCase):
    def test_no_heights_means_no_level_cut(self):
        self.assertIsNone(level_cut('boots', [], 50, DOWN, {'feet'}))

    def test_no_hand_faces_means_no_wrist_cut(self):
        self.assertIsNone(wrist_cut(Vector((0, 0, 1)), Vector((0.5, 0, 1)), [], 3))


def head_column(count):
    obj = column(count, 'Head')
    obj.vertex_groups[0].name = 'mixamorig:Head'
    return obj


class FaceFacesTest(unittest.TestCase):
    def test_the_face_is_the_largest_head_patch_that_is_neither_hair_nor_jacket(self):
        reset_scene()
        labels = {0: 'skin', 1: 'hair', 2: 'jacket', 3: 'skin', 4: 'skin'}
        self.assertEqual(face_faces(head_column(5), labels, hair={4}), [0, 1])


class BindToBoneTest(unittest.TestCase):
    def test_every_vertex_follows_only_the_bone(self):
        reset_scene()
        obj = column(2, 'Spine2')
        bind_to_bone(obj, 'mixamorig:Head')
        self.assertEqual([group.name for group in obj.vertex_groups], ['mixamorig:Head'])
        self.assertEqual({obj.vertex_groups[0].weight(index) for index in range(6)}, {1.0})
