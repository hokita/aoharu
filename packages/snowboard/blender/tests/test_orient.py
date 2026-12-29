import unittest

import numpy as np

from fixture_points import fixture, turned
from trellis_rider.orient import RIDER_HEIGHT, normalising_matrix, upright_yaw


def apply(matrix, points):
    return points @ matrix[:3, :3].T + matrix[:3, 3]


class UprightYawTest(unittest.TestCase):
    def test_finds_the_turn_back_to_facing_minus_y(self):
        points, _ = fixture()
        for yaw in (0, 90, 180, 270):
            with self.subTest(yaw=yaw):
                self.assertEqual(upright_yaw(turned(points, yaw)), (360 - yaw) % 360)


class NormalisingMatrixTest(unittest.TestCase):
    def test_stands_her_on_the_origin_at_rider_height(self):
        points, _ = fixture()
        placed = apply(normalising_matrix(turned(points, 90)), turned(points, 90))
        self.assertAlmostEqual(placed[:, 2].min(), 0.0, places=6)
        self.assertAlmostEqual(placed[:, 2].max(), RIDER_HEIGHT, places=6)
        self.assertAlmostEqual((placed[:, 0].min() + placed[:, 0].max()) / 2, 0.0, places=6)
        self.assertLess(abs(placed[placed[:, 2] < 0.2, 1].mean()), 0.03)


if __name__ == '__main__':
    unittest.main()
