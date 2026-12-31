import unittest

import bmesh
import bpy
import numpy as np

from meshy_rider.palette import LUMA, SOURCE_COLOURS, PART_REGIONS, SHADE_INVARIANT_PARTS, apply_palette, hex_to_srgb, linear_to_srgb, load_palette, nearest_region, srgb_to_linear
from common.scene import reset_scene

SIZE = 64
EDGE_ROWS = 4
DRIFTED_JACKET = (0x66 / 255, 0x8C / 255, 0xA3 / 255, 1.0)
SKIN = (0.91, 0.76, 0.67, 1.0)
IRIS = (0.24, 0.21, 0.21)
LIPS = (0.80, 0.47, 0.33)
BRIGHT_LIPS = (0.91, 0.39, 0.35)
HAIR = (0x1E / 255, 0x1F / 255, 0x24 / 255, 1.0)
QUADS = (
    ('mixamorig:Spine', DRIFTED_JACKET),
    ('mixamorig:LeftHand', SKIN),
    ('mixamorig:Head', SKIN),
    ('mixamorig:Neck', HAIR),
)


def rider_mesh():
    reset_scene()
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    width = 1 / len(QUADS)
    for index in range(len(QUADS)):
        left = index * width
        corners = ((left, 0), (left + width, 0), (left + width, 1), (left, 1))
        face = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in corners])
        for loop, corner in zip(face.loops, corners):
            loop[uv].uv = corner
    mesh = bpy.data.meshes.new('body')
    bm.to_mesh(mesh)
    bm.free()
    body = bpy.data.objects.new('body', mesh)
    bpy.context.scene.collection.objects.link(body)
    for index, (bone, _) in enumerate(QUADS):
        body.vertex_groups.new(name=bone).add(range(index * 4, index * 4 + 4), 1.0, 'REPLACE')
    image = bpy.data.images.new('base', SIZE, SIZE)
    pixels = np.zeros((SIZE, SIZE, 4), np.float32)
    columns = np.array_split(np.arange(SIZE), len(QUADS))
    shade = np.linspace(0.85, 1.15, SIZE)[:, None, None]
    for cols, (_, colour) in zip(columns, QUADS):
        pixels[:, cols] = colour
        pixels[:, cols, :3] *= shade
    image.pixels.foreach_set(pixels.clip(0, 1).ravel())
    material = bpy.data.materials.new('Material_0')
    material.use_nodes = True
    texture = material.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    shader = material.node_tree.nodes['Principled BSDF']
    material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    mesh.materials.append(material)
    return body, image


def column(image, index):
    pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)[..., :3]
    cols = np.array_split(np.arange(SIZE), len(QUADS))[index]
    return pixels[:, cols[2:-2]].reshape(-1, 3)


def chroma(srgb):
    linear = srgb_to_linear(np.asarray(srgb, np.float32))
    return linear / linear.sum()


def palm(image):
    return column(image, 1).reshape(SIZE, -1, 3)[EDGE_ROWS:SIZE // 2 - EDGE_ROWS].reshape(-1, 3)


def luma_spread(srgb):
    luma = srgb_to_linear(srgb) @ LUMA
    return np.ptp(luma) / np.median(luma)


def strand_spread(srgb):
    luma = srgb_to_linear(srgb) @ LUMA
    return np.percentile(luma, 95) / np.percentile(luma, 5)


class NearestRegionTest(unittest.TestCase):
    def picked(self, rgb, regions, level_weight=None):
        chosen = nearest_region(np.array([rgb], np.float32) / 255, regions, level_weight)
        return [name for name, mask in chosen.items() if mask[0]]

    def test_on_the_torso_a_deeply_shaded_jacket_stays_jacket_rather_than_pants(self):
        torso = ('jacket', 'accent', 'pants')
        self.assertEqual(self.picked((45, 60, 72), torso, SHADE_INVARIANT_PARTS['torso']), ['jacket'])
        self.assertEqual(self.picked((45, 60, 72), torso), ['pants'])

    def test_on_the_torso_deeply_shaded_orange_and_blue_are_still_painted(self):
        torso = ('jacket', 'accent', 'pants')
        weight = SHADE_INVARIANT_PARTS['torso']
        self.assertEqual(self.picked((90, 48, 24), torso, weight), ['accent'])
        self.assertEqual(self.picked((60, 84, 98), torso, weight), ['jacket'])

    def test_on_the_torso_skin_coloured_texels_stay_unpainted(self):
        self.assertEqual(self.picked((232, 194, 172), ('jacket', 'accent', 'pants'), SHADE_INVARIANT_PARTS['torso']), [])

    def test_on_the_torso_neutral_dark_straps_are_still_pants(self):
        torso = ('jacket', 'accent', 'pants')
        self.assertEqual(self.picked((38, 40, 48), torso, SHADE_INVARIANT_PARTS['torso']), ['pants'])

    def test_the_jacket_hem_on_the_legs_is_painted_as_jacket(self):
        legs = PART_REGIONS['legs']
        weight = SHADE_INVARIANT_PARTS['legs']
        self.assertEqual(self.picked((99, 138, 161), legs, weight), ['jacket'])
        self.assertEqual(self.picked((45, 60, 72), legs, weight), ['jacket'])
        self.assertEqual(self.picked((40, 42, 51), legs, weight), ['pants'])
        self.assertEqual(self.picked((70, 76, 88), legs, weight), ['pants'])

    def test_only_the_torso_and_legs_rank_by_hue(self):
        self.assertEqual(set(SHADE_INVARIANT_PARTS), {'torso', 'legs'})


class ApplyPaletteTest(unittest.TestCase):
    def test_the_palette_file_holds_the_users_colours(self):
        palette = load_palette()
        self.assertEqual(palette['regions']['jacket'], '#64798A')
        self.assertEqual(palette['regions']['pants'], '#44434A')
        self.assertEqual(palette['regions']['gloves'], '#3D3C44')

    def test_a_drifted_region_lands_its_median_on_the_palette_colour_and_keeps_its_shading(self):
        body, image = rider_mesh()
        apply_palette(body, load_palette())
        jacket = column(image, 0)
        target = hex_to_srgb(load_palette()['regions']['jacket'])
        self.assertTrue(np.allclose(np.median(jacket, axis=0), target, atol=1.5 / 255))
        self.assertGreater(jacket[:, 0].max() - jacket[:, 0].min(), 0.05)

    def test_texels_only_the_detailed_mesh_covers_are_painted_too(self):
        body, image = rider_mesh()
        apply_palette(body, load_palette())
        painted_everywhere = column(image, 0)[-SIZE // 8:]
        body, image = rider_mesh()
        detail = body.copy()
        detail.data = body.data.copy()
        detail.vertex_groups.clear()
        bpy.context.scene.collection.objects.link(detail)
        uv = body.data.uv_layers.active.data
        for loop in body.data.polygons[0].loop_indices:
            uv[loop].uv[1] = 0.25 + 0.5 * uv[loop].uv[1]
        apply_palette(body, load_palette(), covering=detail)
        self.assertTrue(np.allclose(column(image, 0)[-SIZE // 8:], painted_everywhere, atol=0.03))

    def test_the_sampled_interior_median_lands_on_the_palette_colour_when_edges_are_darker(self):
        body, image = rider_mesh()
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        band = np.zeros((SIZE, SIZE), bool)
        band[:, [0, 1, 19, 20]] = True
        band[[0, 1, SIZE - 2, SIZE - 1], :21] = True
        pixels[band, :3] *= 0.85
        image.pixels.foreach_set(pixels.ravel())
        samples = apply_palette(body, load_palette())
        after = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        sampled = np.array([after[SIZE - 1 - y, x, :3] for x, y in samples['regions']['jacket']])
        self.assertTrue(np.allclose(np.median(sampled, axis=0), hex_to_srgb(load_palette()['regions']['jacket']), atol=1.5 / 255))

    def test_a_region_is_still_found_when_its_palette_colour_changes(self):
        body, image = rider_mesh()
        palette = load_palette()
        palette['regions']['jacket'] = '#AA3333'
        samples = apply_palette(body, palette)
        self.assertIn('jacket', samples['regions'])
        self.assertTrue(np.allclose(np.median(column(image, 0), axis=0), hex_to_srgb('#AA3333'), atol=1.5 / 255))

    def test_gloves_take_the_glove_colour_on_palm_and_back_and_keep_their_shading(self):
        body, image = rider_mesh()
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        cols = np.array_split(np.arange(SIZE), len(QUADS))[1]
        stitches = np.where(np.arange(SIZE) % 8 < 2, 0.6, 1.0)[:, None, None]
        pixels[:, cols, :3] = hex_to_srgb(SOURCE_COLOURS['pants']) * stitches
        pixels[:SIZE // 2, cols, :3] = np.array(SKIN[:3]) * stitches[:SIZE // 2]
        image.pixels.foreach_set(pixels.ravel())
        palm_before = luma_spread(palm(image))
        apply_palette(body, load_palette())
        glove = srgb_to_linear(hex_to_srgb(load_palette()['regions']['gloves']))
        rows = srgb_to_linear(column(image, 1)).reshape(SIZE, -1, 3)
        for half in (rows[:SIZE // 2], rows[SIZE // 2:]):
            self.assertTrue(np.allclose(np.median(half.reshape(-1, 3), axis=0), glove, atol=0.01))
        self.assertAlmostEqual(luma_spread(palm(image)), palm_before, delta=0.05)

    def test_face_skin_and_its_shading_stay_as_meshy_made_them(self):
        body, image = rider_mesh()
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        head = np.array_split(np.arange(SIZE), len(QUADS))[2]
        pixels[SIZE // 2 - 1:SIZE // 2 + 1, head, :3] = np.array(SKIN[:3]) * 0.9
        image.pixels.foreach_set(pixels.ravel())
        before = column(image, 2)
        apply_palette(body, load_palette())
        self.assertTrue(np.allclose(column(image, 2), before, atol=1 / 255))

    def test_eyes_lips_and_strands_inside_the_face_keep_meshy_colours(self):
        body, image = rider_mesh()
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        head = np.array_split(np.arange(SIZE), len(QUADS))[2]
        features = {
            'iris': (slice(28, 31), head[5:8], IRIS),
            'lips': (slice(42, 44), head[5:10], LIPS),
            'strand': (slice(20, 21), head[3:12], HAIR[:3]),
        }
        for rows, cols, colour in features.values():
            pixels[rows, cols, :3] = colour
        image.pixels.foreach_set(pixels.ravel())
        before = pixels.copy()
        apply_palette(body, load_palette())
        after = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        for name, (rows, cols, _) in features.items():
            self.assertTrue(np.allclose(after[rows, cols], before[rows, cols], atol=1 / 255), name)

    def lips_on_a_torso_face(self, labelled_head):
        body, image = rider_mesh()
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        torso = np.array_split(np.arange(SIZE), len(QUADS))[0]
        pixels[:, torso, :3] = SKIN[:3]
        pixels[42:44, torso[5:10], :3] = LIPS
        image.pixels.foreach_set(pixels.ravel())
        apply_palette(body, load_palette(), labelled_head=labelled_head)
        after = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        return after[42:44, torso[5:10], :3]

    def test_lips_on_a_face_the_garment_labels_put_on_the_head_keep_meshy_colours(self):
        self.assertTrue(np.allclose(self.lips_on_a_torso_face(labelled_head=[0, 2]), LIPS, atol=1 / 255))

    def test_lips_on_a_torso_face_the_garment_labels_leave_off_the_head_are_painted(self):
        self.assertFalse(np.allclose(self.lips_on_a_torso_face(labelled_head=[2]), LIPS, atol=1 / 255))

    def lips_no_face_skin_encloses(self, labelled_head):
        body, image = rider_mesh()
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        quads = np.array_split(np.arange(SIZE), len(QUADS))
        pixels[:, quads[1], :3] = HAIR[:3]
        pixels[:, quads[2], :3] = HAIR[:3]
        pixels[20:44, quads[2][4:12], :3] = BRIGHT_LIPS
        image.pixels.foreach_set(pixels.ravel())
        apply_palette(body, load_palette(), labelled_head=labelled_head)
        after = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        return after[20:44, quads[2][4:12], :3]

    def test_lips_the_face_skin_cannot_enclose_keep_meshy_colours_on_a_labelled_head(self):
        self.assertTrue(np.allclose(self.lips_no_face_skin_encloses(labelled_head=[2]), BRIGHT_LIPS, atol=1 / 255))

    def test_lips_the_face_skin_cannot_enclose_are_painted_without_head_labels(self):
        self.assertFalse(np.allclose(self.lips_no_face_skin_encloses(labelled_head=None), BRIGHT_LIPS, atol=1 / 255))

    def test_blue_tips_high_on_the_head_are_painted_as_hair(self):
        body, image = rider_mesh()
        for vertex in body.data.polygons[3].vertices:
            body.data.vertices[vertex].co.z = 1.0
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        cols = np.array_split(np.arange(SIZE), len(QUADS))[3]
        pixels[:, cols, :3] = hex_to_srgb(SOURCE_COLOURS['tips'])
        image.pixels.foreach_set(pixels.ravel())
        apply_palette(body, load_palette())
        crown = np.median(column(image, 3), axis=0)
        palette = load_palette()['regions']
        self.assertLess(np.linalg.norm(crown - hex_to_srgb(palette['hair'])), np.linalg.norm(crown - hex_to_srgb(palette['tips'])))

    def test_glove_paint_reaches_into_the_gutter_so_seams_show_no_old_colour(self):
        body, image = rider_mesh()
        third = 1 / len(QUADS)
        inset = 4 / SIZE
        uv = body.data.uv_layers.active.data
        for index in body.data.polygons[1].loop_indices:
            u, v = uv[index].uv
            uv[index].uv = (min(max(u, third + inset), 2 * third - inset), v)
        apply_palette(body, load_palette())
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)[..., :3]
        gutter = int((third + inset) * SIZE) - 1
        glove = hex_to_srgb(load_palette()['regions']['gloves'])
        self.assertTrue(np.allclose(pixels[5:-5, gutter], glove, atol=1.5 / 255))
        self.assertFalse(np.isclose(column(image, 2), glove, atol=10 / 255).all(axis=1).any())

    def test_hair_keeps_the_spread_of_its_strand_highlights(self):
        body, image = rider_mesh()
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        cols = np.array_split(np.arange(SIZE), len(QUADS))[3]
        base = srgb_to_linear(np.array(HAIR[:3], np.float32))
        strands = np.linspace(0.35, 2.3, SIZE)[:, None, None]
        pixels[:, cols, :3] = linear_to_srgb(base * strands)
        image.pixels.foreach_set(pixels.ravel())
        spread = strand_spread(column(image, 3))
        apply_palette(body, load_palette())
        self.assertAlmostEqual(strand_spread(column(image, 3)), spread, delta=spread * 0.05)

    def test_shaded_hood_inside_a_jacket_island_is_painted_as_jacket_not_tips(self):
        band = self.painted_band(SOURCE_COLOURS['jacket'])
        self.assertLess(np.abs(chroma(band) - chroma(hex_to_srgb(load_palette()['regions']['jacket']))).max(), 0.03)

    def test_blue_tips_inside_a_hair_island_stay_tips(self):
        band = self.painted_band(SOURCE_COLOURS['hair'])
        self.assertLess(np.abs(chroma(band) - chroma(hex_to_srgb(load_palette()['regions']['tips']))).max(), 0.03)

    def painted_band(self, island_colour):
        body, image = rider_mesh()
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        cols = np.array_split(np.arange(SIZE), len(QUADS))[3]
        pixels[:, cols, :3] = hex_to_srgb(island_colour)
        pixels[24:32, cols, :3] = hex_to_srgb(SOURCE_COLOURS['tips'])
        image.pixels.foreach_set(pixels.ravel())
        apply_palette(body, load_palette())
        after = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        return np.median(after[26:30, cols[3:-3], :3].reshape(-1, 3), axis=0)

    def test_samples_point_inside_their_regions_in_top_down_texel_rows(self):
        body, image = rider_mesh()
        samples = apply_palette(body, load_palette())
        self.assertEqual((samples['width'], samples['height']), (SIZE, SIZE))
        self.assertEqual(sorted(samples['regions']), ['gloves', 'hair', 'jacket', 'skin'])
        third = SIZE / len(QUADS)
        self.assertTrue(all(x < third for x, _ in samples['regions']['jacket']))
        self.assertTrue(all(third <= x < 2 * third for x, _ in samples['regions']['gloves']))

    def test_linear_conversion_matches_srgb(self):
        self.assertAlmostEqual(float(srgb_to_linear(np.array(0.5))), 0.214, places=3)
