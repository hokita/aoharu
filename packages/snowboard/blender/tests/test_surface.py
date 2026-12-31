import unittest

import bpy
import numpy as np

from meshy_rider.palette import apply_palette, load_palette
from meshy_rider.surface import ROUGHNESS
from test_palette import QUADS, SIZE, rider_mesh

ORM_SIZE = SIZE // 2


def with_orm(body):
    material = body.data.materials[0]
    nodes, links = material.node_tree.nodes, material.node_tree.links
    image = bpy.data.images.new('orm', ORM_SIZE, ORM_SIZE)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(np.ones(ORM_SIZE * ORM_SIZE * 4, np.float32))
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = image
    split = nodes.new('ShaderNodeSeparateColor')
    links.new(texture.outputs['Color'], split.inputs['Color'])
    shader = nodes['Principled BSDF']
    links.new(split.outputs['Green'], shader.inputs['Roughness'])
    links.new(split.outputs['Blue'], shader.inputs['Metallic'])
    return image


def column_middle(image, index):
    pixels = np.array(image.pixels[:], np.float32).reshape(ORM_SIZE, ORM_SIZE, 4)
    width = ORM_SIZE // len(QUADS)
    return pixels[ORM_SIZE // 2, index * width + width // 2]


class SurfaceTest(unittest.TestCase):
    def test_each_region_gets_its_own_roughness(self):
        body, _ = rider_mesh()
        orm = with_orm(body)
        apply_palette(body, load_palette())
        self.assertAlmostEqual(column_middle(orm, 0)[1], ROUGHNESS['jacket'], places=2)
        self.assertAlmostEqual(column_middle(orm, 1)[1], ROUGHNESS['gloves'], places=2)

    def test_regions_stay_non_metal(self):
        body, _ = rider_mesh()
        orm = with_orm(body)
        apply_palette(body, load_palette())
        self.assertEqual(column_middle(orm, 0)[2], 0)

    def test_a_body_without_a_roughness_map_still_paints(self):
        body, image = rider_mesh()
        apply_palette(body, load_palette())
        self.assertTrue(image.is_dirty or image.packed_file)
