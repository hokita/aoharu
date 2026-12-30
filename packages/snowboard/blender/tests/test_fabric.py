import unittest

import bpy
from mathutils import Vector

from common.export import export_glb
from common.scene import reset_scene
from meshy_rider.build import build_rider
from meshy_rider.fabric import FABRICS, orm_image
from meshy_rider.parts import merge_parts
from test_build import raw_folder
from test_clips import glb_json


def texel(image, uv):
    width, height = image.size
    x = min(int(uv.x * width), width - 1)
    y = min(int(uv.y * height), height - 1)
    pixels = image.pixels[:]
    start = (y * width + x) * 4
    return pixels[start:start + 4]


def face_uv(obj, face):
    layer = obj.data.uv_layers.active.data
    return sum((Vector(layer[index].uv) for index in face.loop_indices), Vector((0, 0))) / face.loop_total


def roughness_of(obj):
    image = orm_image(obj.active_material)
    face = max(obj.data.polygons, key=lambda polygon: polygon.area)
    return texel(image, face_uv(obj, face))[1]


class FabricTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = raw_folder()
        reset_scene()
        cls.rig, _ = build_rider(cls.raw)
        cls.parts = {child.name: child for child in cls.rig.children if child.type == 'MESH'}

    def test_each_fabric_bakes_its_own_roughness(self):
        jacket, pants = roughness_of(self.parts['jacket']), roughness_of(self.parts['pants'])
        self.assertLess(jacket, pants)
        self.assertAlmostEqual(jacket, FABRICS['jacket'].roughness, delta=0.12)
        self.assertAlmostEqual(pants, FABRICS['pants'].roughness, delta=0.12)



class ExportTest(unittest.TestCase):
    def test_occlusion_rides_in_the_roughness_texture(self):
        raw = raw_folder()
        reset_scene()
        rig, _ = build_rider(raw)
        merge_parts(rig)
        out = raw / 'fabric.glb'
        export_glb(out)
        material = glb_json(out)['materials'][0]
        self.assertEqual(material['occlusionTexture']['index'], material['pbrMetallicRoughness']['metallicRoughnessTexture']['index'])
        self.assertIn('normalTexture', material)
