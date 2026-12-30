import unittest

import bmesh
import bpy
import numpy as np

from meshy_rider.palette import LUMA, SOURCE_COLOURS, apply_palette, hex_to_srgb, linear_to_srgb, load_palette, srgb_to_linear
from common.scene import reset_scene

SIZE = 64
DRIFTED_JACKET = (0x66 / 255, 0x8C / 255, 0xA3 / 255, 1.0)
SKIN = (0.91, 0.76, 0.67, 1.0)
IRIS = (0.24, 0.21, 0.21)
LIPS = (0.80, 0.47, 0.33)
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


class ApplyPaletteTest(unittest.TestCase):
    def test_the_palette_file_holds_the_users_colours(self):
        palette = load_palette()
        self.assertEqual(palette['regions']['jacket'], '#7195AC')
        self.assertEqual(palette['regions']['gloves'], palette['regions']['pants'])

    def test_a_drifted_region_lands_its_median_on_the_palette_colour_and_keeps_its_shading(self):
        body, image = rider_mesh()
        apply_palette(body, load_palette())
        jacket = column(image, 0)
        target = hex_to_srgb('#7195AC')
        self.assertTrue(np.allclose(np.median(jacket, axis=0), target, atol=1.5 / 255))
        self.assertGreater(jacket[:, 0].max() - jacket[:, 0].min(), 0.05)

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
        self.assertTrue(np.allclose(np.median(sampled, axis=0), hex_to_srgb('#7195AC'), atol=1.5 / 255))

    def test_a_region_is_still_found_when_its_palette_colour_changes(self):
        body, image = rider_mesh()
        palette = load_palette()
        palette['regions']['jacket'] = '#AA3333'
        samples = apply_palette(body, palette)
        self.assertIn('jacket', samples['regions'])
        self.assertTrue(np.allclose(np.median(column(image, 0), axis=0), hex_to_srgb('#AA3333'), atol=1.5 / 255))

    def test_the_hands_are_painted_the_flat_glove_colour(self):
        body, image = rider_mesh()
        apply_palette(body, load_palette())
        self.assertTrue(np.allclose(column(image, 1), hex_to_srgb('#292D34'), atol=1.5 / 255))

    def test_face_skin_is_warmed_to_the_palette_skin_and_keeps_its_shading(self):
        body, image = rider_mesh()
        before = column(image, 2) @ LUMA
        apply_palette(body, load_palette())
        skin = column(image, 2)
        target = hex_to_srgb(load_palette()['regions']['skin'])
        self.assertTrue(np.allclose(np.median(skin, axis=0), target, atol=2 / 255))
        after = skin @ LUMA
        self.assertAlmostEqual(np.ptp(after) / np.median(after), np.ptp(before) / np.median(before), delta=0.05)

    def test_head_detail_is_sharpened_without_pulling_in_the_empty_gutter(self):
        body, image = rider_mesh()
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        brow = slice(SIZE // 2 - 1, SIZE // 2 + 1)
        head_cols = np.array_split(np.arange(SIZE), len(QUADS))[2]
        pixels[brow, head_cols[:], :3] = np.array(SKIN[:3]) * 0.9
        image.pixels.foreach_set(pixels.ravel())
        contrast_before = 1 - pixels[SIZE // 2, head_cols[8], :3].mean() / pixels[SIZE // 2 + 3, head_cols[8], :3].mean()
        apply_palette(body, load_palette())
        after = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        contrast_after = 1 - after[SIZE // 2, head_cols[8], :3].mean() / after[SIZE // 2 + 3, head_cols[8], :3].mean()
        self.assertGreater(contrast_after, contrast_before * 1.1)
        edge = after[5:-5, head_cols[-1], :3] @ LUMA
        inner = after[5:-5, head_cols[-4], :3] @ LUMA
        self.assertGreater(edge.mean(), inner.mean() * 0.9)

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
        self.assertTrue(np.allclose(pixels[5:-5, gutter], hex_to_srgb('#292D34'), atol=1.5 / 255))
        glove = hex_to_srgb('#292D34')
        self.assertFalse(np.isclose(column(image, 2), glove, atol=10 / 255).all(axis=1).any())

    def test_hair_keeps_strand_highlights_well_above_its_median(self):
        body, image = rider_mesh()
        pixels = np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)
        cols = np.array_split(np.arange(SIZE), len(QUADS))[3]
        base = srgb_to_linear(np.array(HAIR[:3], np.float32))
        strands = np.linspace(0.35, 2.3, SIZE)[:, None, None]
        pixels[:, cols, :3] = linear_to_srgb(base * strands)
        image.pixels.foreach_set(pixels.ravel())
        apply_palette(body, load_palette())
        luma = srgb_to_linear(column(image, 3)) @ LUMA
        self.assertGreater(np.percentile(luma, 95) / np.percentile(luma, 5), 5)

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
