import unittest

import bpy
import numpy as np

from common.scene import reset_scene
from meshy_rider.head_neck import CHIN_DROP, FILLER_RADIUS, drop_neck_mark, filler_faces, mark_neck, neck_centre, neck_marked

LANDMARKS = {'mouth': (0.0, -0.1, 1.46)}


class FillerFacesTest(unittest.TestCase):
    def test_the_filler_is_the_old_head_below_the_chin_inside_the_collar_outside_the_face_and_not_old_tips(self):
        centre = neck_centre(LANDMARKS)
        below = 1.46 - CHIN_DROP - 0.01
        centres = np.array([
            [centre[0], centre[1], below],
            [centre[0], centre[1], below],
            [centre[0], centre[1], 1.46],
            [centre[0] + FILLER_RADIUS * 1.2, centre[1], below],
            [centre[0], centre[1], below],
            [centre[0], centre[1], below],
        ])
        face = np.array([False, True, False, False, False, False])
        regions = ['hair', 'hair', 'hair', 'hair', 'tips', 'crown_tips']
        self.assertEqual(filler_faces(face, regions, centres, LANDMARKS).tolist(), [True, False, False, False, False, False])


class NeckMarkTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        bpy.ops.mesh.primitive_grid_add(x_subdivisions=2, y_subdivisions=1)
        self.grid = bpy.context.object

    def test_marked_faces_give_their_vertices_and_the_mark_can_be_dropped(self):
        self.assertEqual(neck_marked(self.grid), set())
        mark_neck(self.grid, {0})
        self.assertEqual(neck_marked(self.grid), set(self.grid.data.polygons[0].vertices))
        drop_neck_mark(self.grid)
        self.assertEqual(neck_marked(self.grid), set())
