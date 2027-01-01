import colorsys
import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.face_region import LANDMARKS
from meshy_rider.face_tone import BLUSH, cheek_weight, goal_affine, texel_surface, toned, ycc

SKIN = (0.91, 0.76, 0.67)
HAIR = (0.12, 0.12, 0.14)
LIP = (0.80, 0.40, 0.38)
GOAL_SKIN = (0.90, 0.70, 0.65)
GOAL_BLUSH = (0.82, 0.58, 0.54)
LIT_SKIN = (0.97, 0.86, 0.80)
SHEET_LIT_CHEEK_SATURATION = 0.27


def rows(*colours):
    return np.array(colours, np.float32)


def saturation(colour):
    return colorsys.rgb_to_hsv(*colour)[1]


class Toned(unittest.TestCase):
    def tone(self, source, goal, weight, blush=None):
        cheeks = None if blush is None else np.array(blush, np.float32)
        return toned(rows(*source), rows(*goal), np.array(weight, np.float32), cheeks)

    def test_lit_skin_ends_at_least_as_saturated_as_the_sheet_lit_cheek(self):
        out = self.tone([LIT_SKIN], [GOAL_SKIN], [0.0])[0]
        self.assertGreaterEqual(saturation(out), SHEET_LIT_CHEEK_SATURATION)

    def test_lit_skin_gains_more_colour_than_mid_skin(self):
        lit, mid = self.tone([LIT_SKIN, SKIN], [GOAL_SKIN, GOAL_SKIN], [0.0, 0.0])
        self.assertGreater(saturation(lit) / saturation(LIT_SKIN), saturation(mid) / saturation(SKIN))

    def test_cheek_blush_turns_skin_redder_at_its_own_lightness(self):
        mid = tuple(c * 0.8 for c in SKIN)
        plain, cheek = self.tone([mid, mid], [GOAL_SKIN, GOAL_SKIN], [0.0, 0.0], blush=[0.0, 1.0])
        self.assertAlmostEqual(float(ycc(rows(cheek))[0, 2] - ycc(rows(plain))[0, 2]), float(BLUSH[1]), places=3)
        self.assertAlmostEqual(float(ycc(rows(cheek))[0, 0]), float(ycc(rows(plain))[0, 0]), places=3)

    def test_blush_leaves_lips_alone(self):
        np.testing.assert_allclose(self.tone([LIP], [GOAL_SKIN], [1.0], blush=[1.0]), rows(LIP), atol=0.01)

    def test_hair_is_left_alone(self):
        np.testing.assert_allclose(self.tone([HAIR], [GOAL_SKIN], [1.0]), rows(HAIR), atol=1e-6)

    def test_lips_keep_their_colour(self):
        np.testing.assert_allclose(self.tone([LIP], [GOAL_SKIN], [1.0]), rows(LIP), atol=0.01)

    def test_skin_outside_the_goal_still_warms(self):
        before = ycc(rows(SKIN))[0, 2]
        after = ycc(self.tone([SKIN], [GOAL_SKIN], [0.0]))[0, 2]
        self.assertGreater(after, before + 0.02)

    def test_skin_under_the_goal_blush_turns_redder_than_under_plain_skin(self):
        plain, blush = self.tone([SKIN, SKIN], [GOAL_SKIN, GOAL_BLUSH], [1.0, 1.0])
        self.assertGreater(ycc(rows(blush))[0, 2], ycc(rows(plain))[0, 2] + 0.005)

    def test_skin_keeps_its_own_lightness(self):
        light, dark = tuple(c * 0.85 for c in SKIN), tuple(c * 0.75 for c in SKIN)
        toned_rows = self.tone([light, dark], [GOAL_SKIN, GOAL_SKIN], [1.0, 1.0])
        np.testing.assert_allclose(ycc(toned_rows)[:, 0], ycc(rows(light, dark))[:, 0], atol=1e-3)


class CheekWeight(unittest.TestCase):
    def weights(self, *points):
        return cheek_weight(np.array(points, np.float32))

    def test_the_cheeks_below_each_eye_blush_fully(self):
        eyes_z = (LANDMARKS['right_eye'][2] + LANDMARKS['left_eye'][2]) / 2
        span = eyes_z - LANDMARKS['mouth'][2]
        for name, outward in (('right_eye', -1), ('left_eye', 1)):
            x, y, _ = LANDMARKS[name]
            with self.subTest(eye=name):
                self.assertGreater(self.weights((x + outward * 0.008, y, eyes_z - 0.45 * span))[0], 0.9)

    def test_forehead_nose_and_mouth_do_not_blush(self):
        x, y, z = LANDMARKS['mouth']
        forehead, nose, mouth = self.weights((0.0, y, z + 0.11), (0.0, y, z + 0.03), (x, y, z))
        self.assertEqual((forehead, nose, mouth), (0.0, 0.0, 0.0))


class GoalAffine(unittest.TestCase):
    def test_landmarks_land_on_their_sheet_pixels(self):
        marks = [(-0.03, -0.1, 1.52), (0.03, -0.1, 1.52), (0.0, -0.11, 1.46)]
        pixels = [(133, 175), (210, 174), (172, 246)]
        affine = goal_affine(marks, pixels)
        for (x, _, z), pixel in zip(marks, pixels):
            np.testing.assert_allclose(affine @ np.array([x, z, 1.0]), pixel, atol=1e-6)


class TexelSurface(unittest.TestCase):
    def test_texels_carry_the_surface_point_under_them(self):
        reset_scene()
        bm = bmesh.new()
        bm.loops.layers.uv.new('UVMap')
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5, matrix=Matrix.Identity(4), calc_uvs=True)
        mesh = bpy.data.meshes.new('head')
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new('head', mesh)
        bpy.context.scene.collection.objects.link(obj)
        points, normals, covered = texel_surface(obj, {0}, 8)
        self.assertGreater(covered.mean(), 0.9)
        np.testing.assert_allclose(points[covered][:, 2], 0.0, atol=1e-6)
        np.testing.assert_allclose(normals[covered][:, 2], 1.0, atol=1e-6)
        corner = points[0, 0]
        self.assertLess(corner[0], -0.4)
        self.assertLess(corner[1], -0.4)
