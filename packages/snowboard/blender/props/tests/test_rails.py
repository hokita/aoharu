import unittest

import bpy

from props.build import build_props, reset_scene
from props.rails import SHAPE
from test_props import bounds, gltf_points, triangles


class RailPropsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        reset_scene()
        build_props()

    def prop(self, name):
        return bpy.data.objects[name]

    def test_box_and_rail_run_from_their_tail_along_z_at_the_game_size(self):
        for name in ('box', 'rail'):
            shape = SHAPE[name]
            (x0, x1), (y0, y1), (z0, z1) = bounds(self.prop(name))
            self.assertAlmostEqual(z0, 0, places=3)
            self.assertAlmostEqual(z1, shape['length'], places=3)
            self.assertAlmostEqual(y0, 0, places=3)
            self.assertAlmostEqual(y1, shape['top'], places=3)
            self.assertAlmostEqual((x0 + x1) / 2, 0, places=3)
        (x0, x1), _, _ = bounds(self.prop('box'))
        self.assertAlmostEqual(x1 - x0, SHAPE['box']['width'], places=3)

    def test_box_top_is_flat_across_its_width(self):
        top = [p for p in gltf_points(self.prop('box')) if p[1] > SHAPE['box']['top'] - 0.001]
        self.assertAlmostEqual(min(p[0] for p in top), -SHAPE['box']['width'] / 2, places=3)
        self.assertAlmostEqual(max(p[0] for p in top), SHAPE['box']['width'] / 2, places=3)

    def test_rail_bar_is_round_and_thin_on_posts_that_stand_on_the_snow(self):
        bar = [p for p in gltf_points(self.prop('rail')) if p[1] > SHAPE['rail']['top'] - 0.1]
        self.assertLessEqual(max(abs(p[0]) for p in bar), SHAPE['rail']['width'] / 2 + 0.001)
        self.assertGreaterEqual(len({round(p[0], 3) for p in bar}), 5)
        feet = [p for p in gltf_points(self.prop('rail')) if p[1] < 0.001]
        self.assertGreaterEqual(len({round(p[2]) for p in feet}), 2)

    def test_box_and_rail_stay_cheap(self):
        self.assertLessEqual(triangles(self.prop('box')), 60)
        self.assertLessEqual(triangles(self.prop('rail')), 140)

    def test_box_and_rail_wear_steel_tops_over_marker_orange_and_dark_supports(self):
        for name in ('box', 'rail'):
            values = [tuple(c.color[:3]) for c in self.prop(name).data.color_attributes[0].data]
            steel = [v for v in values if 0.25 < min(v) and max(v) - min(v) < 0.12]
            self.assertTrue(steel, name)
        box = [tuple(c.color[:3]) for c in self.prop('box').data.color_attributes[0].data]
        self.assertTrue(any(v[0] > 0.7 and 0.1 < v[1] < 0.35 and v[2] < 0.05 for v in box))
        rail = [tuple(c.color[:3]) for c in self.prop('rail').data.color_attributes[0].data]
        self.assertTrue(any(max(v) < 0.05 for v in rail))
