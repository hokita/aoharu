import unittest

import bpy
import numpy as np

from common.scene import reset_scene
from meshy_rider.head_merge import joined


def cube(name, x, material):
    bpy.ops.mesh.primitive_cube_add(size=0.1, location=(x, 0, 0))
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(bpy.data.materials.new(material))
    return obj


class JoinedTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_the_first_part_keeps_the_leading_face_indices_and_both_materials(self):
        face, hair = cube('face', 0.0, 'old'), cube('hair', 1.0, 'new')
        merged, leading = joined(face, hair, 'head')
        self.assertEqual(merged.name, 'head')
        self.assertEqual(leading, 6)
        self.assertEqual(len(merged.data.polygons), 12)
        centres = np.array([p.center.x for p in merged.data.polygons])
        self.assertTrue((centres[:6] < 0.5).all() and (centres[6:] > 0.5).all())
        self.assertEqual(sorted(m.name for m in merged.data.materials), ['new', 'old'])
        self.assertEqual({o.name for o in bpy.data.objects}, {'head'})

