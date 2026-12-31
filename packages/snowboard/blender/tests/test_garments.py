import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.scene import reset_scene
from meshy_rider.garments import face_neighbours, face_samples, nearest_bones

SIZE = 8


def plane(name, segments, z=0.0):
    bm = bmesh.new()
    bm.loops.layers.uv.new('UVMap')
    bmesh.ops.create_grid(bm, x_segments=segments, y_segments=segments, size=0.5, matrix=Matrix.Translation((0.5, 0.5, z)), calc_uvs=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def rig(bones):
    data = bpy.data.armatures.new('Armature')
    obj = bpy.data.objects.new('Armature', data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (head, tail) in bones.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj


class FaceSamples(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_each_face_reads_the_region_and_colour_under_it_through_the_body_uvs(self):
        body = plane('body', 4)
        high = plane('high', 8, z=0.001)
        pixels = np.zeros((SIZE, SIZE, 3), np.float32)
        pixels[:, SIZE // 2:] = (0.2, 0.4, 0.8)
        masks = {'jacket': np.zeros((SIZE, SIZE), bool)}
        masks['jacket'][:, SIZE // 2:] = True
        regions, colours = face_samples(high, body, masks, pixels)
        centres = [p.center for p in high.data.polygons]
        for centre, region, colour in zip(centres, regions, colours):
            right = centre.x > 0.5
            self.assertEqual(region, 'jacket' if right else None)
            self.assertAlmostEqual(float(colour[2]), 0.8 if right else 0.0, places=5)


class NearestBones(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_names_the_closest_deforming_bone_segment(self):
        armature = rig({'mixamorig:Spine': ((0, 0, 1), (0, 0, 1.3)), 'mixamorig:LeftArm': ((0.2, 0, 1.3), (0.5, 0, 1.3))})
        names = nearest_bones(np.array([[0.05, 0, 1.1], [0.4, 0, 1.32]]), armature)
        self.assertEqual(names, ['mixamorig:Spine', 'mixamorig:LeftArm'])


class FaceNeighbours(unittest.TestCase):
    def test_faces_sharing_an_edge_are_neighbours(self):
        reset_scene()
        obj = plane('grid', 2)
        neighbours = face_neighbours(obj)
        self.assertEqual(sorted(len(n) for n in neighbours), [2, 2, 2, 2])


if __name__ == '__main__':
    unittest.main()
