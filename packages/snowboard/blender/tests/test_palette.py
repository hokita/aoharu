import unittest

import bmesh
import bpy
import numpy as np

from meshy_rider.palette import apply_palette, hex_to_srgb, load_palette, srgb_to_linear
from common.scene import reset_scene

SIZE = 64
DRIFTED_JACKET = (0x66 / 255, 0x8C / 255, 0xA3 / 255, 1.0)
SKIN = (0.91, 0.76, 0.67, 1.0)
QUADS = (('mixamorig:Spine', DRIFTED_JACKET), ('mixamorig:LeftHand', SKIN), ('mixamorig:Head', SKIN))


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

    def test_skin_on_the_face_is_kept(self):
        body, image = rider_mesh()
        before = column(image, 2).copy()
        apply_palette(body, load_palette())
        self.assertTrue(np.array_equal(column(image, 2), before))

    def test_samples_point_inside_their_regions_in_top_down_texel_rows(self):
        body, image = rider_mesh()
        samples = apply_palette(body, load_palette())
        self.assertEqual((samples['width'], samples['height']), (SIZE, SIZE))
        self.assertEqual(sorted(samples['regions']), ['gloves', 'jacket'])
        third = SIZE / len(QUADS)
        self.assertTrue(all(x < third for x, _ in samples['regions']['jacket']))
        self.assertTrue(all(third <= x < 2 * third for x, _ in samples['regions']['gloves']))

    def test_linear_conversion_matches_srgb(self):
        self.assertAlmostEqual(float(srgb_to_linear(np.array(0.5))), 0.214, places=3)
