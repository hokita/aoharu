import math
import unittest

import bmesh
import bpy
import numpy as np

from common.scene import reset_scene
from meshy_rider.cuffs import clean_cuffs
from meshy_rider.palette import LUMA, hex_to_srgb, load_palette, srgb_to_linear

SLEEVE_RADIUS = 0.05
SLEEVE_LENGTH = 0.2
SIZE = 256
SEGMENTS = 32


def tube(name, radius, bottom, top, rings=24, closed_bottom=False):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    heights = [bottom + (top - bottom) * i / rings for i in range(rings + 1)]
    grid = [[bm.verts.new((radius * math.cos(2 * math.pi * j / SEGMENTS), radius * math.sin(2 * math.pi * j / SEGMENTS), z)) for j in range(SEGMENTS)] for z in heights]
    for i in range(rings):
        for j in range(SEGMENTS):
            k = (j + 1) % SEGMENTS
            face = bm.faces.new((grid[i][j], grid[i][k], grid[i + 1][k], grid[i + 1][j]))
            for loop, (column, row) in zip(face.loops, ((j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1))):
                loop[uv].uv = (column / SEGMENTS, 0.02 + 0.96 * row / rings)
    if closed_bottom:
        centre = bm.verts.new((0, 0, bottom - radius))
        for j in range(SEGMENTS):
            bm.faces.new((grid[0][(j + 1) % SEGMENTS], grid[0][j], centre))
    bm.normal_update()
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def sleeve():
    return tube('jacket', SLEEVE_RADIUS, 0.0, SLEEVE_LENGTH)


def glove(radius, top=0.02):
    return tube('gloves', radius, -0.12, top, rings=14, closed_bottom=True)


def row(z):
    return int((0.02 + 0.96 * z / SLEEVE_LENGTH) * SIZE)


def sleeve_image(rng):
    palette = load_palette()['regions']
    image = bpy.data.images.new('jacket_diffuse', SIZE, SIZE)
    pixels = np.ones((SIZE, SIZE, 4), np.float32)
    pixels[..., :3] = hex_to_srgb(palette['jacket'])
    dark = hex_to_srgb(palette['gloves'])
    strap = slice(row(0.03), row(0.05))
    speckle = rng.random((strap.stop - strap.start, SIZE)) < 0.5
    pixels[strap, :, :3] = np.where(speckle[..., None], dark * 0.35, dark * 1.6)
    rim = slice(row(0.0), row(0.006))
    blotches = rng.random((rim.stop - rim.start, SIZE)) < 0.4
    pixels[rim, :, :3] = np.where(blotches[..., None], dark, pixels[rim, :, :3])
    pixels[row(0.16):row(0.19), 40:80, :3] = dark * 0.35
    image.pixels.foreach_set(pixels.ravel())
    return image


def read(image):
    return np.array(image.pixels[:], np.float32).reshape(SIZE, SIZE, 4)[..., :3]


def luma(srgb):
    return srgb_to_linear(srgb) @ LUMA


class CleanCuffs(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.jacket, self.gloves = sleeve(), glove(SLEEVE_RADIUS - 0.004)
        self.image = sleeve_image(np.random.default_rng(7))
        self.before = read(self.image)
        clean_cuffs(self.jacket, self.image, self.gloves)
        self.after = read(self.image)

    def test_the_strap_becomes_one_solid_dark(self):
        strap = luma(self.after[row(0.031):row(0.049)])
        self.assertLess(np.percentile(strap, 95) / np.percentile(strap, 5), 1.35)

    def test_the_strap_stays_as_dark_as_it_was(self):
        self.assertAlmostEqual(np.median(luma(self.after[row(0.031):row(0.049)])), np.median(luma(self.before[row(0.031):row(0.049)])), delta=0.01)

    def test_no_glove_coloured_blotch_is_left_at_the_sleeve_opening(self):
        jacket_luma = float(luma(hex_to_srgb(load_palette()['regions']['jacket'])))
        self.assertGreater(luma(self.after[row(0.0) + 1:row(0.006)]).min(), jacket_luma * 0.7)

    def test_dark_details_away_from_the_cuff_are_untouched(self):
        self.assertTrue(np.array_equal(self.after[row(0.16):row(0.19)], self.before[row(0.16):row(0.19)]))

    def test_plain_sleeve_texels_are_untouched(self):
        self.assertTrue(np.array_equal(self.after[row(0.07):row(0.15)], self.before[row(0.07):row(0.15)]))


if __name__ == '__main__':
    unittest.main()
