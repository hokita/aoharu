import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.face_region import face_normals, face_region, transferred_region
from meshy_rider.garments import face_centres, face_neighbours

CELLS = 20
CELL = 0.01
RINGS = 3
REACH = 0.015
FACING_FRONT = Matrix.Rotation(np.pi / 2, 4, 'X')


def grid(name, cells=CELLS):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=cells, y_segments=cells, size=CELLS * CELL / 2, matrix=FACING_FRONT)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def cells(obj, chosen):
    half = CELLS * CELL / 2
    return np.array([chosen(int((p.center.x + half) / CELL), int((p.center.z + half) / CELL)) for p in obj.data.polygons])


def landmark(x, z):
    half = CELLS * CELL / 2
    return ((x + 0.5) * CELL - half, 0.0, (z + 0.5) * CELL - half)


class FaceRegion(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.obj = grid('head')
        self.hair = cells(self.obj, lambda x, z: z >= 14)
        self.eye = cells(self.obj, lambda x, z: 15 <= x <= 17 and 4 <= z <= 5)
        self.lid = cells(self.obj, lambda x, z: 3 <= x <= 12 and 6 <= z <= 13)
        self.lid_by_eye = cells(self.obj, lambda x, z: 7 <= x <= 8 and 7 <= z <= 8)
        self.skin = ~self.hair & ~self.eye & ~self.lid
        self.region = face_region(
            self.skin, face_neighbours(self.obj), face_centres(self.obj), face_normals(self.obj),
            rings=RINGS, landmarks=[landmark(7.5, 7.5)], reach=REACH,
        )

    def test_a_feature_enclosed_by_skin_joins_the_face(self):
        self.assertTrue(self.region[self.eye].all())

    def test_a_feature_joined_to_the_hair_joins_the_face_near_a_landmark(self):
        self.assertTrue(self.region[self.lid_by_eye].all())

    def test_the_same_feature_stays_out_away_from_the_landmark(self):
        self.assertFalse(self.region[cells(self.obj, lambda x, z: 6 <= x <= 9 and 11 <= z <= 13)].any())

    def test_skin_stays_in_the_face(self):
        self.assertTrue(self.region[self.skin].all())

    def test_hair_away_from_landmarks_stays_out(self):
        far = self.hair & cells(self.obj, lambda x, z: z >= 15)
        self.assertFalse(self.region[far].any())


class TransferredRegion(unittest.TestCase):
    def test_a_coarser_mesh_takes_the_label_under_each_face(self):
        reset_scene()
        fine = grid('fine')
        coarse = grid('coarse', CELLS // 2)
        region = cells(fine, lambda x, z: z < 10)
        moved = transferred_region(fine, region, coarse)
        expected = np.array([p.center.z < 0 for p in coarse.data.polygons])
        self.assertTrue((moved == expected).all())
