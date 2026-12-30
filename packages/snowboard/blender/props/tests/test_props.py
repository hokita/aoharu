import math
import unittest

import bpy

from props.build import BACKDROP_NAMES, PROP_NAMES, build_backdrop, build_props, reset_scene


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
        build_backdrop()

    def prop(self, name):
        return bpy.data.objects[name]

    def test_builds_one_mesh_object_per_prop(self):
        self.assertEqual(sorted(PROP_NAMES), ['box', 'kicker', 'larch', 'larch_far', 'net', 'pole', 'rail', 'rock', 'spruce', 'spruce_far'])
        self.assertEqual(sorted(BACKDROP_NAMES), ['range_far', 'range_near'])
        for name in PROP_NAMES + BACKDROP_NAMES:
            self.assertEqual(self.prop(name).type, 'MESH')

    def test_kicker_spans_its_footprint_from_its_tail_in_unit_run_and_height(self):
        from props.kicker import SHAPE, half_footprint
        (x0, x1), (y0, y1), (z0, z1) = bounds(self.prop('kicker'))
        half = half_footprint() / SHAPE['width']
        for got, want in [(x0, -half), (x1, half), (y0, 0), (y1, 1), (z0, 0), (z1, 1)]:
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

    def test_far_spruce_keeps_the_silhouette_with_a_third_of_the_triangles(self):
        def reach_and_height(name):
            points = gltf_points(self.prop(name))
            return max(math.hypot(x, z) for x, _, z in points), max(y for _, y, _ in points)

        near, far = reach_and_height('spruce'), reach_and_height('spruce_far')
        self.assertAlmostEqual(near[0], far[0], delta=0.25)
        self.assertAlmostEqual(near[1], far[1], places=2)
        self.assertLessEqual(triangles(self.prop('spruce_far')) * 3, triangles(self.prop('spruce')) + 40)


    def test_net_is_a_four_metre_section_along_z_with_posts(self):
        net = self.prop('net')
        netting = {i for p in net.data.polygons if p.material_index == 1 for i in p.vertices}
        points = [(v.co.x, v.co.z, -v.co.y) for v in net.data.vertices if v.index in netting]
        (z0, z1) = (min(p[2] for p in points), max(p[2] for p in points))
        (_, _), (y0, y1), _ = bounds(net)
        above_mounds = [p[0] for p in gltf_points(net) if p[1] > 0.15]
        x0, x1 = min(above_mounds), max(above_mounds)
        self.assertAlmostEqual(z1 - z0, 4, places=2)
        self.assertAlmostEqual(z0, -2, places=2)
        self.assertLess(x1 - x0, 0.2)
        self.assertTrue(1.1 <= y1 <= 1.4, y1)
        self.assertEqual(len(self.prop('net').material_slots), 2)

    def test_netting_strands_are_a_deep_saturated_orange_in_srgb(self):
        image = bpy.data.images['netting']
        self.assertEqual(image.colorspace_settings.name, 'sRGB')
        size = image.size[0]
        y = size // 2
        pixels = image.pixels[:]
        strands = [pixels[(y * size + x) * 4:(y * size + x) * 4 + 4] for x in range(size)]
        r, g, b, _ = next(p for p in strands if p[3] == 1.0)
        self.assertGreater(r, 0.85)
        self.assertLess(g, 0.42)
        self.assertLess(b, 0.06)

    def test_netting_has_solid_webbing_along_its_top_and_bottom(self):
        from props.net import V_TOP
        image = bpy.data.images['netting']
        size = image.size[0]
        pixels = image.pixels[:]
        for v in (0.01, V_TOP - 0.01):
            y = int(v * size)
            row = [pixels[(y * size + x) * 4 + 3] for x in range(size)]
            self.assertEqual(min(row), 1.0, v)
        net = self.prop('net').data
        uv = net.uv_layers[0].data
        tops = {round(uv[i].uv.y, 4) for p in net.polygons if p.material_index == 1
                for i in p.loop_indices if net.vertices[net.loops[i].vertex_index].co.z > 0.6}
        self.assertEqual(tops, {round(V_TOP, 4)})

    def test_trunk_shows_under_the_lowest_branches(self):
        for name in ('spruce', 'spruce_far'):
            branches = [y for x, y, z in gltf_points(self.prop(name)) if math.hypot(x, z) > 0.3]
            self.assertGreaterEqual(min(branches), 0.45, name)

    def test_spruce_tiers_step_irregularly(self):
        points = gltf_points(self.prop('spruce'))
        bands = [max((math.hypot(x, z) for x, y, z in points if 1 + 0.5 * i <= y < 1.5 + 0.5 * i), default=0)
                 for i in range(8)]
        self.assertTrue(any(upper > lower * 1.02 for lower, upper in zip(bands, bands[1:])), bands)

    def test_pole_is_a_padded_marker_one_and_a_half_metres_tall(self):
        (_, _), (y0, y1), _ = bounds(self.prop('pole'))
        self.assertAlmostEqual(y1 - y0, 1.5, places=2)
        pad = [p for p in gltf_points(self.prop('pole')) if p[1] > 0.15]
        x0, x1 = min(p[0] for p in pad), max(p[0] for p in pad)
        z0, z1 = min(p[2] for p in pad), max(p[2] for p in pad)
        self.assertTrue(0.12 <= x1 - x0 <= 0.25, x1 - x0)
        self.assertTrue(0.08 <= z1 - z0 <= 0.2, z1 - z0)

    def test_pole_pad_is_marker_orange_under_a_dark_cap(self):
        values = [tuple(c.color[:3]) for c in self.prop('pole').data.color_attributes[0].data]
        self.assertTrue(any(v[0] > 0.7 and 0.1 < v[1] < 0.35 and v[2] < 0.05 for v in values))
        self.assertTrue(any(max(v) < 0.05 for v in values))

    def test_kicker_top_meets_the_collider_across_its_whole_width(self):
        tolerance = 0.035
        by_run = {}
        for x, y, z in gltf_points(self.prop('kicker')):
            by_run.setdefault(round(z, 4), []).append((x, y))
        for run, points in by_run.items():
            collider = run * run
            top = max(y for _, y in points)
            self.assertAlmostEqual(top, collider, places=4)
            edge = [y for x, y in points if abs(x) >= 0.5 - 1e-6 and y >= collider - tolerance]
            self.assertTrue(edge or collider < tolerance, run)

    def test_kicker_banks_lie_on_the_surface_the_game_collides_with(self):
        from props.kicker import SHAPE, surface
        for x, y, z in gltf_points(self.prop('kicker')):
            if z >= 1 - 1e-6:
                continue
            want = surface(x * SHAPE['width'], z * SHAPE['length']) / SHAPE['height']
            self.assertAlmostEqual(y, want, places=4)

    def test_kicker_ramp_and_banks_shade_smoothly_and_the_back_wall_stays_flat(self):
        mesh = self.prop('kicker').data
        for polygon in mesh.polygons:
            facing_back = polygon.normal.y < -0.9
            self.assertEqual(polygon.use_smooth, not facing_back, tuple(polygon.normal))

    def test_kicker_bank_is_half_height_half_way_out(self):
        from props.kicker import SHAPE, bank_run, surface
        along = SHAPE['length'] / 2
        across = SHAPE['width'] / 2 + bank_run(along) / 2
        self.assertAlmostEqual(surface(across, along), SHAPE['height'] / 8, places=6)

    def test_kicker_lip_is_brighter_than_its_shaded_sides(self):
        values = [sum(c.color[:3]) / 3 for c in self.prop('kicker').data.color_attributes[0].data]
        self.assertGreater(max(values) - min(values), 0.25)

    def test_spruce_silhouettes_differ_by_yaw(self):
        import math as m
        for name in ('spruce', 'spruce_far'):
            sectors = [0.0] * 6
            for x, y, z in gltf_points(self.prop(name)):
                if 1.0 < y < 3.5:
                    sector = int((m.atan2(z, x) + m.pi) / (2 * m.pi) * 6) % 6
                    sectors[sector] = max(sectors[sector], m.hypot(x, z))
            self.assertLessEqual(min(sectors) / max(sectors), 0.85, name)

    def test_lower_branches_carry_the_heaviest_snow(self):
        from props.branches import COLUMN, SIZE, SNOW_COLUMNS
        from props.spruce import HEAVY_SNOW_BELOW
        mesh = self.prop('spruce').data
        uv = mesh.uv_layers[0].data
        heavy = (len(SNOW_COLUMNS) - 1) * COLUMN / SIZE, len(SNOW_COLUMNS) * COLUMN / SIZE
        lower = [p for p in mesh.polygons if p.normal.z > 0.3 and p.center.z < HEAVY_SNOW_BELOW]
        self.assertTrue(lower)
        for polygon in lower:
            u = uv[polygon.loop_indices[0]].uv.x
            self.assertTrue(heavy[0] <= u < heavy[1], u)

    def test_bark_has_deep_fissures(self):
        from props.branches import BARK_TOP, COLUMN, NEEDLE_COLUMN, SIZE
        pixels = bpy.data.images['spruce_branches'].pixels[:]
        y = int(BARK_TOP * SIZE / 2)
        row = [sum(pixels[(y * SIZE + x) * 4:(y * SIZE + x) * 4 + 3]) / 3
               for x in range(NEEDLE_COLUMN * COLUMN, SIZE)]
        self.assertGreaterEqual(max(row) - min(row), 0.2)

    def test_spruces_share_one_needle_and_snow_texture_on_uvs(self):
        for name in ('spruce', 'spruce_far'):
            obj = self.prop(name)
            self.assertEqual(len(obj.material_slots), 1)
            images = [n.image for n in obj.material_slots[0].material.node_tree.nodes
                      if n.type == 'TEX_IMAGE']
            self.assertEqual([i.name for i in images], ['spruce_branches'])
            self.assertEqual(len(obj.data.uv_layers), 1)
        image = bpy.data.images['spruce_branches']
        self.assertEqual(tuple(image.size), (512, 512))

    def test_branch_texture_holds_snow_white_and_needle_green(self):
        pixels = bpy.data.images['spruce_branches'].pixels[:]
        texels = [pixels[i:i + 3] for i in range(0, len(pixels), 4 * 97)]
        self.assertTrue(any(min(t) > 0.8 for t in texels))
        self.assertTrue(any(t[1] > t[0] and t[1] > t[2] and max(t) < 0.25 for t in texels))

    def test_branch_edges_are_ragged_needles_cut_by_alpha(self):
        from props.branches import COLUMN, FRINGE, MARGIN, NOTCH_REACH, SIZE
        material = bpy.data.materials['spruce']
        self.assertEqual(material.surface_render_method, 'DITHERED')
        pixels = bpy.data.images['spruce_branches'].pixels[:]

        def alpha(local_u, reach):
            x = int(MARGIN + local_u * (COLUMN - 2 * MARGIN))
            y = int((0.98 - 0.96 * reach) * SIZE)
            return pixels[(y * SIZE + x) * 4 + 3]

        inside = [alpha(u / 20, r / 20) for u in range(21) for r in range(2, 10)]
        self.assertTrue(all(a == 1.0 for a in inside))
        edge = [alpha(u / 64, (1 - (1 - NOTCH_REACH) * min(u / 64, 1 - u / 64) * 2) - FRINGE / 2)
                for u in range(65)]
        cut = sum(1 for a in edge if a == 0.0) / len(edge)
        self.assertTrue(0.2 <= cut <= 0.8, cut)

    def test_transparent_netting_texels_keep_the_strand_colour(self):
        from props.net import STRAND
        image = bpy.data.images['netting']
        pixels = image.pixels[:]
        clear = [pixels[i:i + 3] for i in range(0, len(pixels), 4) if pixels[i + 3] == 0]
        self.assertTrue(clear)
        for rgb in clear:
            for got, want in zip(rgb, STRAND):
                self.assertAlmostEqual(got, want, places=2)

    def test_netting_blends_so_distant_mesh_reads_as_translucent_orange(self):
        self.assertEqual(bpy.data.materials['netting'].surface_render_method, 'BLENDED')
        alpha = bpy.data.images['netting'].pixels[3::4]
        coverage = sum(1 for a in alpha if a > 0.5) / len(alpha)
        self.assertTrue(0.55 <= coverage <= 0.7, coverage)

    def test_net_posts_are_marker_orange_in_vertex_colours(self):
        net = self.prop('net').data
        post = net.materials[0]
        self.assertTrue(any(n.type == 'VERTEX_COLOR' for n in post.node_tree.nodes))
        values = [tuple(c.color[:3]) for c in net.color_attributes[0].data]
        self.assertTrue(any(v[0] > 0.6 and v[2] < 0.05 for v in values))

    def test_netting_vertex_colours_leave_its_texture_untinted(self):
        net = self.prop('net').data
        colours = net.color_attributes[0].data
        for polygon in net.polygons:
            if polygon.material_index == 1:
                for index in polygon.loop_indices:
                    self.assertEqual(tuple(colours[index].color), (1.0, 1.0, 1.0, 1.0))

    def test_net_top_sags_a_hand_between_posts(self):
        tops = {}
        for x, y, z in gltf_points(self.prop('net')):
            if abs(x) < 1e-4 and y > 0.6:
                tops[round(z, 3)] = y
        at_post = tops[0.0]
        mid_span = tops[1.0]
        self.assertGreaterEqual(at_post - mid_span, 0.1)

    def test_branch_snow_is_shaded_into_clumps(self):
        pixels = bpy.data.images['spruce_branches'].pixels[:]
        snow = [sum(pixels[i:i + 3]) / 3 for i in range(0, len(pixels), 4 * 7)
                if min(pixels[i:i + 3]) > 0.6 and pixels[i + 3] == 1.0]
        mean = sum(snow) / len(snow)
        spread = (sum((v - mean) ** 2 for v in snow) / len(snow)) ** 0.5
        self.assertGreaterEqual(spread, 0.05)

    def test_kicker_wears_a_groomed_snow_texture(self):
        kicker = self.prop('kicker')
        images = [n.image for n in kicker.material_slots[0].material.node_tree.nodes
                  if n.type == 'TEX_IMAGE']
        self.assertEqual([i.name for i in images], ['kicker_snow'])
        self.assertEqual(len(kicker.data.uv_layers), 1)
        image = images[0]
        width, height = image.size
        pixels = image.pixels[:]
        row = [pixels[(height // 2 * width + x) * 4] for x in range(width)]
        column = [pixels[(y * width + width // 2) * 4] for y in range(height)]
        self.assertGreater(max(row) - min(row), 2 * (max(column) - min(column)))

    def test_kicker_top_shows_two_ruts_along_the_run(self):
        from props.kicker import RUTS
        image = bpy.data.images['kicker_snow']
        width, height = image.size
        pixels = image.pixels[:]

        def column_mean(u):
            x = int(u * width)
            return sum(pixels[(y * width + x) * 4] for y in range(height)) / height

        top = [column_mean(i / 400) for i in range(200)]
        for rut in RUTS:
            self.assertLess(column_mean(rut / 2), sum(top) / len(top) - 0.08)
        uv = self.prop('kicker').data.uv_layers[0].data
        mesh = self.prop('kicker').data
        tops = [p for p in mesh.polygons if p.area > 1e-6 and all(abs(mesh.vertices[v].co.x) <= 0.5 + 1e-6 for v in p.vertices) and p.normal.z > 0.5]
        us = [uv[i].uv.x for p in tops for i in p.loop_indices]
        self.assertGreaterEqual(min(us), 0.0)
        self.assertLessEqual(max(us), 0.5)
        self.assertGreater(max(us) - min(us), 0.45)

    def test_posts_and_poles_meet_the_snow_without_mounds(self):
        for name in ('net', 'pole'):
            mesh = self.prop(name).data
            colours = mesh.color_attributes[0].data
            mounds = [p for p in mesh.polygons
                      if p.center.z < 0.1 and min(colours[i].color[:3] for i in p.loop_indices)[0] > 0.8]
            self.assertEqual(mounds, [], name)

    def test_stays_inside_triangle_caps(self):
        caps = {'spruce': 480, 'spruce_far': 130, 'kicker': 760, 'net': 48, 'pole': 84, 'range_near': 2600, 'range_far': 2600, 'larch': 260, 'larch_far': 90, 'rock': 200}
        for name, cap in caps.items():
            self.assertLessEqual(triangles(self.prop(name)), cap, name)

    def ring(self, name):
        return gltf_points(self.prop(name))

    def test_ranges_circle_the_camera_inside_the_sky_dome(self):
        from props.mountains import FAR, NEAR
        for name, spec in (('range_near', NEAR), ('range_far', FAR)):
            points = self.ring(name)
            radii = [math.hypot(x, z) for x, _, z in points]
            self.assertGreaterEqual(min(radii), spec['inner'] - 1e-3, name)
            self.assertLessEqual(max(radii), spec['outer'] + 1e-3, name)
            self.assertLess(max(radii), 196, name)
            sectors = {int((math.atan2(z, x) + math.pi) / (2 * math.pi) * 12) % 12 for x, _, z in points}
            self.assertEqual(len(sectors), 12, name)

    def test_far_peaks_stand_above_the_near_ridges_and_bases_sink_below_the_horizon(self):
        elevation = lambda p: math.degrees(math.atan2(p[1], math.hypot(p[0], p[2])))
        near = [elevation(p) for p in self.ring('range_near')]
        far = [elevation(p) for p in self.ring('range_far')]
        self.assertGreater(max(far), max(near))
        self.assertTrue(3 <= max(near) <= 6, max(near))
        self.assertTrue(5 <= max(far) <= 9, max(far))
        self.assertLess(min(near), -3)

    def test_ridges_vary_around_the_ring(self):
        points = self.ring('range_far')
        tops = [0.0] * 36
        for x, y, z in points:
            sector = int((math.atan2(z, x) + math.pi) / (2 * math.pi) * 36) % 36
            tops[sector] = max(tops[sector], y)
        self.assertGreater(max(tops) - min(tops), 8)

    def test_snow_caps_the_peaks_and_rock_shows_on_steep_upper_faces(self):
        mesh = self.prop('range_far').data
        colours = mesh.color_attributes[0].data
        brightness = lambda i: sum(colours[i].color[:3]) / 3
        mean = lambda values: sum(values) / len(values)
        loops = [(mesh.loops[i].vertex_index, i, p.normal.z) for p in mesh.polygons for i in p.loop_indices]
        by_height = sorted(loops, key=lambda loop: mesh.vertices[loop[0]].co.z)
        tops = by_height[-len(loops) // 20:]
        steep = [loop for loop in by_height[len(loops) // 2:] if loop[2] < 0.55]
        self.assertTrue(steep)
        self.assertGreater(mean([brightness(i) for _, i, _ in tops]), mean([brightness(i) for _, i, _ in steep]) + 0.15)

    def test_range_bases_dissolve_fully_into_the_sky_dome_horizon_seen_in_their_direction(self):
        from props.mountains import sky_haze
        for name in ('range_near', 'range_far'):
            mesh = self.prop(name).data
            colours = mesh.color_attributes[0].data
            lowest = min(mesh.vertices, key=lambda v: v.co.z)
            base = next(loop.index for loop in mesh.loops if loop.vertex_index == lowest.index)
            expected = sky_haze(lowest.co)
            for k in range(3):
                self.assertAlmostEqual(colours[base].color[k], expected[k], places=3, msg=name)

    def test_haze_glows_warm_toward_the_sun_like_the_sky_dome(self):
        from props.mountains import HAZE, SUN, sky_haze
        toward = sky_haze(SUN * 150)
        away = sky_haze(-SUN * 150)
        self.assertGreater(toward[0] - toward[2], away[0] - away[2] + 0.1)
        for k in range(3):
            self.assertAlmostEqual(away[k], HAZE[k], places=6)

    def test_the_far_range_is_hazier_than_the_near_one(self):
        from props.mountains import HAZE
        def haze_distance(name):
            colours = self.prop(name).data.color_attributes[0].data
            return sum(sum(abs(c.color[k] - HAZE[k]) for k in range(3)) for c in colours) / len(colours)
        self.assertLess(haze_distance('range_far'), haze_distance('range_near'))

    def test_slopes_facing_the_game_sun_are_shaded_lighter(self):
        from props.mountains import SUN, sunlight
        away = -SUN.x, -SUN.y, -SUN.z
        self.assertAlmostEqual(sunlight(tuple(SUN)), 1.0)
        self.assertAlmostEqual(sunlight(away), 0.0)
        self.assertAlmostEqual(SUN.length, 1.0, places=6)
        self.assertGreater(SUN.z, 0)
        self.assertLess(SUN.y, 0)

    def test_slopes_facing_the_sun_take_the_colour_of_the_game_sun(self):
        import json
        import pathlib
        from props.mountains import SUN, face_light, linear
        sky = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'scripts' / 'sky.json').read_text())
        lit = face_light(tuple(SUN))
        expected = linear(sky['sunlight'].lstrip('#'))
        for k in range(3):
            self.assertAlmostEqual(lit[k], expected[k], places=6)

    def uvs(self, name):
        mesh = self.prop(name).data
        return [loop.uv for loop in mesh.uv_layers.active.data]

    def test_larches_stand_as_tall_as_the_spruce_and_are_bare_bark(self):
        from props.branches import BARK_TOP, COLUMN, NEEDLE_COLUMN, SIZE
        spruce_top = bounds(self.prop('spruce'))[1][1]
        for name in ('larch', 'larch_far'):
            (x0, x1), (y0, y1), (z0, z1) = bounds(self.prop(name))
            self.assertAlmostEqual(y0, 0.0, places=3, msg=name)
            self.assertTrue(0.85 * spruce_top <= y1 <= 1.1 * spruce_top, (name, y1))
            self.assertTrue(1.2 <= max(-x0, x1, -z0, z1) <= 2.6, name)
            for uv in self.uvs(name):
                self.assertGreaterEqual(uv.x, NEEDLE_COLUMN * COLUMN / SIZE - 1e-6, name)
                self.assertLessEqual(uv.y, BARK_TOP + 1e-6, name)

    def test_larch_branches_sweep_up_and_out_from_the_trunk(self):
        points = gltf_points(self.prop('larch'))
        outer = [p for p in points if math.hypot(p[0], p[2]) > 1.0]
        self.assertTrue(outer)
        self.assertGreater(min(p[1] for p in outer), 1.0)

    def test_rock_is_a_half_sunk_boulder_of_the_shared_radius(self):
        from props.rock import SHAPE
        radius, sunk = SHAPE['radius'], SHAPE['sunk']
        centre = radius * (1 - 2 * sunk)
        points = gltf_points(self.prop('rock'))
        for x, y, z in points:
            distance = math.hypot(x, y - centre, z)
            self.assertTrue(0.7 * radius <= distance <= 1.1 * radius, distance)
        self.assertLess(min(p[1] for p in points), -0.5 * radius)
        self.assertAlmostEqual(max(p[1] for p in points), radius * 2 * (1 - sunk), delta=0.25 * radius)

    def test_rock_carries_snow_on_top_and_bare_stone_on_its_sides(self):
        mesh = self.prop('rock').data
        colours = mesh.color_attributes[0].data
        brightness = lambda p: sum(sum(colours[i].color[:3]) / 3 for i in p.loop_indices) / len(p.loop_indices)
        tops = [p for p in mesh.polygons if p.normal.z > 0.8]
        sides = [p for p in mesh.polygons if abs(p.normal.z) < 0.3]
        self.assertTrue(tops and sides)
        self.assertGreater(min(brightness(p) for p in tops), max(brightness(p) for p in sides))

