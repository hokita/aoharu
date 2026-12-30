import math
import unittest

import bpy

from props.build import PROP_NAMES, build_props, reset_scene


def gltf_points(obj):
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    points = [obj.matrix_world @ v.co for v in mesh.vertices]
    return [(p.x, p.z, -p.y) for p in points]


def bounds(obj):
    points = gltf_points(obj)
    return [(min(p[i] for p in points), max(p[i] for p in points)) for i in range(3)]


def triangles(obj):
    mesh = obj.data
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


class PropsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        reset_scene()
        build_props()

    def prop(self, name):
        return bpy.data.objects[name]

    def test_builds_one_mesh_object_per_prop(self):
        self.assertEqual(sorted(PROP_NAMES), ['kicker', 'net', 'pole', 'spruce', 'spruce_far'])
        for name in PROP_NAMES:
            self.assertEqual(self.prop(name).type, 'MESH')

    def test_kicker_fills_a_unit_box_from_its_tail(self):
        (x0, x1), (y0, y1), (z0, z1) = bounds(self.prop('kicker'))
        for got, want in [(x0, -0.5), (x1, 0.5), (y0, 0), (y1, 1), (z0, 0), (z1, 1)]:
            self.assertAlmostEqual(got, want, places=3)

    def test_kicker_ramp_rises_with_the_square_of_the_run(self):
        top = {}
        for x, y, z in gltf_points(self.prop('kicker')):
            if abs(x) < 0.3:
                key = round(z, 3)
                top[key] = max(top.get(key, 0), y)
        for z, y in top.items():
            self.assertLessEqual(y, z * z + 0.02)
        self.assertAlmostEqual(top.get(0.5, 0), 0.25, places=2)

    def test_spruce_stands_on_the_origin_about_as_tall_as_the_old_pine(self):
        (x0, x1), (y0, y1), (z0, z1) = bounds(self.prop('spruce'))
        self.assertAlmostEqual(y0, 0, places=2)
        self.assertTrue(6 <= y1 <= 7.5, y1)
        self.assertTrue(3.6 <= x1 - x0 <= 5, x1 - x0)

    def test_far_spruce_keeps_the_silhouette_with_a_quarter_of_the_triangles(self):
        def reach_and_height(name):
            points = gltf_points(self.prop(name))
            return max(math.hypot(x, z) for x, _, z in points), max(y for _, y, _ in points)

        near, far = reach_and_height('spruce'), reach_and_height('spruce_far')
        self.assertAlmostEqual(near[0], far[0], delta=0.25)
        self.assertAlmostEqual(near[1], far[1], places=2)
        self.assertLessEqual(triangles(self.prop('spruce_far')) * 4, triangles(self.prop('spruce')) + 40)

    def test_spruce_carries_snow_in_its_vertex_colours(self):
        colors = self.prop('spruce').data.color_attributes
        self.assertEqual(len(colors), 1)
        values = [tuple(c.color[:3]) for c in colors[0].data]
        self.assertTrue(any(min(v) > 0.8 for v in values))
        self.assertTrue(any(v[1] > v[0] and v[1] > v[2] and max(v) < 0.2 for v in values))

    def test_net_is_a_four_metre_section_along_z_with_posts(self):
        (x0, x1), (y0, y1), (z0, z1) = bounds(self.prop('net'))
        self.assertAlmostEqual(z1 - z0, 4, places=2)
        self.assertAlmostEqual(z0, -2, places=2)
        self.assertLess(x1 - x0, 0.2)
        self.assertTrue(1.1 <= y1 <= 1.4, y1)
        self.assertEqual(len(self.prop('net').material_slots), 2)

    def test_netting_strands_are_the_marker_orange_in_srgb(self):
        image = bpy.data.images['netting']
        self.assertEqual(image.colorspace_settings.name, 'sRGB')
        self.assertAlmostEqual(image.pixels[0], 0xf0 / 255, places=2)
        self.assertAlmostEqual(image.pixels[1], 0x7a / 255, places=2)

    def test_pole_is_a_slim_marker_one_and_a_half_metres_tall(self):
        (x0, x1), (y0, y1), _ = bounds(self.prop('pole'))
        self.assertAlmostEqual(y1 - y0, 1.5, places=2)
        self.assertLess(x1 - x0, 0.12)

    def test_stays_inside_triangle_caps(self):
        caps = {'spruce': 1400, 'spruce_far': 260, 'kicker': 400, 'net': 300, 'pole': 120}
        for name, cap in caps.items():
            self.assertLessEqual(triangles(self.prop(name)), cap, name)
