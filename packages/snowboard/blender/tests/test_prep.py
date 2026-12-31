import unittest

import numpy as np

from sheet.images import load_pixels
from sheet.prep import above, crop_view, cutout, foreground
from sheet.views import FACE_V2_SHEET, FACE_V2_VIEWS, FACE_VIEWS, FULLBODY_SHEET, FULLBODY_VIEWS, HAIR_CUT, HAIR_V2_VIEWS

GREY = (0.8, 0.81, 0.83)


def sheet(height=120, width=200):
    pixels = np.ones((height, width, 4), dtype=np.float32)
    pixels[..., :3] = GREY
    pixels[20:100, 40:70, :3] = (0.2, 0.3, 0.5)
    pixels[50:60, 50:60, :3] = GREY
    return pixels


class ForegroundTest(unittest.TestCase):
    def test_background_is_what_touches_the_border(self):
        mask = foreground(sheet())
        self.assertFalse(mask[0, 0])
        self.assertTrue(mask[30, 45])
        self.assertTrue(mask[55, 55], 'a background-coloured patch inside the figure stays')
        self.assertEqual(int(mask.sum()), 80 * 30)


class FloorShadowTest(unittest.TestCase):
    def test_cool_shadow_under_the_feet_is_background_and_warm_boots_stay(self):
        pixels = sheet(height=200)
        pixels[100:190, 40:70, :3] = (0.2, 0.3, 0.5)
        pixels[180:190, 40:70, :3] = (0.706, 0.682, 0.667)
        pixels[190:196, 30:80, :3] = (0.569, 0.561, 0.592)
        mask = foreground(pixels)
        self.assertFalse(mask[193, 35], 'floor shadow')
        self.assertTrue(mask[185, 50], 'boot')

    def test_shadow_colours_above_the_floor_band_stay(self):
        pixels = sheet(height=200)
        pixels[40:50, 70:80, :3] = (0.569, 0.561, 0.592)
        self.assertTrue(foreground(pixels)[45, 75])


class CropViewTest(unittest.TestCase):
    def test_crops_by_fractions_of_the_sheet(self):
        view = crop_view(sheet(), (0.25, 0.5, 0.0, 1.0))
        self.assertEqual(view.shape, (120, 50, 4))


if __name__ == '__main__':
    unittest.main()


class CutoutTest(unittest.TestCase):
    def test_tight_crop_with_transparent_background_and_padding(self):
        image = cutout(sheet(), padding=5)
        self.assertEqual(image.shape, (90, 40, 4))
        self.assertEqual(float(image[0, 0, 3]), 0.0)
        self.assertEqual(float(image[10, 10, 3]), 1.0)
        self.assertTrue(np.allclose(image[10, 10, :3], (0.2, 0.3, 0.5)))
        self.assertEqual(float(image[50, 15, 3]), 1.0, 'an inner background-coloured patch stays opaque')

    def test_keeps_the_sheet_scale(self):
        big = np.ones((1400, 300, 4), dtype=np.float32)
        big[..., :3] = GREY
        big[100:1300, 100:200, :3] = 0.1
        self.assertEqual(cutout(big, padding=0).shape, (1200, 100, 4))


class FaceViewsTest(unittest.TestCase):
    def test_face_sheet_views_are_its_three_equal_columns(self):
        pixels = np.zeros((420, 1260, 4), dtype=np.float32)
        names = ('face_front', 'face_three_quarter', 'face_side')
        shapes = [crop_view(pixels, FACE_VIEWS[name]).shape[:2] for name in names]
        self.assertEqual(shapes, [(420, 420)] * 3)


class SheetV2ViewsTest(unittest.TestCase):
    def test_face_sheet_v2_views_are_its_four_equal_columns(self):
        pixels = np.zeros((420, 1260, 4), dtype=np.float32)
        shapes = [crop_view(pixels, box).shape[:2] for box in FACE_V2_VIEWS.values()]
        self.assertEqual(list(FACE_V2_VIEWS), ['v2_face_front', 'v2_face_three_quarter', 'v2_face_side', 'v2_face_back'])
        self.assertEqual(shapes, [(420, 315)] * 4)

    def test_each_full_body_view_holds_one_whole_figure(self):
        sheet = load_pixels(FULLBODY_SHEET)
        self.assertEqual(list(FULLBODY_VIEWS), ['v2_front', 'v2_side', 'v2_back'])
        for name, box in FULLBODY_VIEWS.items():
            mask = foreground(crop_view(sheet, box))
            columns = np.flatnonzero(mask.any(axis=0))
            with self.subTest(name):
                self.assertGreater(columns[0], 0)
                self.assertLess(columns[-1], mask.shape[1] - 1)


class HairViewsTest(unittest.TestCase):
    def test_everything_below_the_cut_turns_to_background_and_leaves_the_cutout(self):
        pixels = sheet()
        kept = cutout(above(pixels, 0.5), 0)
        self.assertEqual(kept.shape[0], 60 - 20)
        self.assertTrue(np.allclose(above(pixels, 0.5)[60:, :, :3], GREY, atol=1e-3))

    def test_the_hair_views_are_the_four_goal_heads_cut_above_the_collar(self):
        self.assertEqual(list(HAIR_V2_VIEWS), ['v2_hair_front', 'v2_hair_three_quarter', 'v2_hair_side', 'v2_hair_back'])
        goal = load_pixels(FACE_V2_SHEET)
        collar = lambda rgb: int(((rgb[..., 0] - rgb[..., 2]) > 0.45).sum())
        for name, box in HAIR_V2_VIEWS.items():
            view = crop_view(goal, box)
            with self.subTest(name):
                self.assertGreater(collar(view[..., :3]), 500)
                self.assertEqual(collar(above(view, HAIR_CUT)[..., :3]), 0)
