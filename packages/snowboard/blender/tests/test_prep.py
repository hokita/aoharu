import unittest

import numpy as np

from trellis_rider.prep import crop_view, cutout, foreground, model_input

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


class ModelInputTest(unittest.TestCase):
    def test_square_tight_crop_on_black(self):
        image = model_input(sheet())
        self.assertEqual(image.shape, (80, 80, 3))
        self.assertTrue(np.all(image[:, :25] == 0), 'left margin is black')
        self.assertTrue(np.all(image[:, 55:] == 0), 'right margin is black')
        self.assertTrue(np.allclose(image[10, 30], (0.2, 0.3, 0.5)))

    def test_large_crops_are_scaled_to_the_model_size(self):
        big = np.ones((1400, 300, 4), dtype=np.float32)
        big[..., :3] = GREY
        big[100:1300, 100:200, :3] = 0.1
        self.assertEqual(model_input(big, limit=1024).shape, (1024, 1024, 3))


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
