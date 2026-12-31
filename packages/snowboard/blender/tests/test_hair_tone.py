import unittest

import numpy as np

from meshy_rider.hair_tone import fade_heights, fade_samples, hair_colours, lifted_occlusion

FADE = (0.27, 0.05)
HAIR = np.array([0.03, 0.035, 0.04])
TIPS = np.array([0.03, 0.11, 0.19])


def column(lumas):
    count = len(lumas)
    heights = np.linspace(1.0, 0.0, count)
    linear = np.repeat(np.asarray(lumas, float)[:, None], 3, axis=1)
    return linear, heights


class HairColoursTest(unittest.TestCase):
    def test_the_crown_takes_the_hair_colour_and_the_ends_take_the_tips_colour(self):
        linear, heights = column([0.05] * 200)
        out = hair_colours(linear, heights, HAIR, TIPS, FADE)
        np.testing.assert_allclose(out[0], HAIR, atol=1e-6)
        np.testing.assert_allclose(out[-1], TIPS, atol=1e-6)
        np.testing.assert_allclose(out[100], HAIR, atol=1e-6)

    def test_the_fade_rises_steadily_through_the_lower_part(self):
        linear, heights = column([0.05] * 200)
        blue = hair_colours(linear, heights, HAIR, TIPS, FADE)[:, 2]
        self.assertTrue((np.diff(blue) >= -1e-9).all())
        self.assertLess(blue[140], blue[170])

    def test_a_brighter_strand_stays_brighter_than_its_neighbours(self):
        lumas = [0.05] * 200
        lumas[50] = 0.1
        linear, heights = column(lumas)
        out = hair_colours(linear, heights, HAIR, TIPS, FADE)
        self.assertAlmostEqual(out[50][0] / out[49][0], 2.0, places=3)

    def test_the_source_own_gradient_does_not_brighten_the_ends(self):
        linear, heights = column(np.linspace(0.03, 0.3, 200))
        out = hair_colours(linear, heights, HAIR, TIPS, FADE)
        np.testing.assert_allclose(out[-1], TIPS, rtol=0.1)
        np.testing.assert_allclose(out[0], HAIR, rtol=0.1)


class FadeHeightsTest(unittest.TestCase):
    def test_the_fade_starts_between_eyes_and_mouth_and_ends_below_the_mouth(self):
        landmarks = {'right_eye': (0, 0, 1.52), 'left_eye': (0, 0, 1.52), 'mouth': (0, 0, 1.46)}
        start, full = fade_heights(landmarks)
        self.assertTrue(1.46 < start < 1.52)
        self.assertLess(full, 1.46)


class LiftedOcclusionTest(unittest.TestCase):
    def test_occlusion_keeps_only_part_of_its_darkening(self):
        np.testing.assert_allclose(lifted_occlusion(np.array([1.0, 0.5, 0.0]), 0.2), [1.0, 0.9, 0.8])


class FadeSamplesTest(unittest.TestCase):
    def test_hair_and_tips_are_sampled_only_where_the_fade_is_settled(self):
        rows = np.array([0, 1, 2, 3])
        cols = np.array([5, 6, 7, 8])
        blend = np.array([0.0, 0.5, 1.0, 0.0])
        samples = fade_samples(rows, cols, blend, 10)
        self.assertEqual(samples['hair']['points'], [[5, 9], [8, 6]])
        self.assertEqual(samples['tips']['points'], [[7, 7]])
        self.assertEqual((samples['tips']['width'], samples['tips']['height'], samples['tips']['material']), (10, 10, 'head'))
