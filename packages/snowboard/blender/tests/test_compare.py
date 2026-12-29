import unittest

import numpy as np

from trellis_rider.compare import figure, side_by_side


def canvas(height, width, figure_box):
    pixels = np.ones((height, width, 4), dtype=np.float32)
    pixels[..., :3] = 0.8
    top, bottom, left, right = figure_box
    pixels[top:bottom, left:right, :3] = 0.2
    return pixels


class FigureTest(unittest.TestCase):
    def test_crops_to_the_figure_with_a_small_margin(self):
        cropped = figure(canvas(200, 100, (50, 150, 40, 60)))
        self.assertEqual(cropped.shape[0], 106)
        self.assertEqual(cropped.shape[1], 26)


class SideBySideTest(unittest.TestCase):
    def test_scales_both_to_one_height_with_a_gap(self):
        pair = side_by_side(canvas(100, 40, (0, 100, 0, 40)), canvas(50, 50, (0, 50, 0, 50)), height=200, gap=10)
        self.assertEqual(pair.shape, (200, 80 + 10 + 200, 4))
        self.assertTrue(np.all(pair[:, 80:90, :3] == 1.0))


if __name__ == '__main__':
    unittest.main()
