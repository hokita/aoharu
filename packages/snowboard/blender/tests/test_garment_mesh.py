import tempfile
import unittest
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from common.scene import reset_scene
from dome import open_dome
from meshy_rider.garment_mesh import KEPT_SHARE, SPECS, TRIANGLE_BUDGET, GarmentCollapsed, Spec, check_extent, normal_size, shape_garment, wire_maps
from meshy_rider.mesh import triangle_count

SIZE = 16


def sphere(name, segments=96):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=segments // 2, radius=0.2, matrix=Matrix.Identity(4))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > 0.15], context='FACES')
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def cap_triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons if p.center.z < -0.1)


class Specs(unittest.TestCase):
    def test_the_five_garments_fit_the_triangle_budget(self):
        self.assertEqual(sorted(SPECS), ['boots', 'gloves', 'head', 'jacket', 'pants'])
        self.assertLessEqual(sum(spec.triangles for spec in SPECS.values()), TRIANGLE_BUDGET)


class ShapeGarment(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_decimated_garments_land_near_their_triangle_target(self):
        obj = sphere('boots')
        shape_garment(obj, Spec('decimate', 2000, SIZE))
        self.assertLessEqual(triangle_count(obj), 2000)
        self.assertGreater(triangle_count(obj), 1500)

    def test_kept_faces_get_their_share_of_the_triangles(self):
        obj = sphere('head')
        kept = np.array([p.center.z < -0.1 for p in obj.data.polygons])
        shape_garment(obj, Spec('decimate', 2000, SIZE), kept)
        self.assertLessEqual(triangle_count(obj), 2000)
        self.assertGreater(triangle_count(obj), 1500)
        self.assertAlmostEqual(cap_triangles(obj) / triangle_count(obj), KEPT_SHARE, delta=0.06)

    def test_quad_garments_land_near_their_triangle_target(self):
        obj = open_dome('jacket', 0.2, 0.15)
        shape_garment(obj, Spec('quads', 1600, SIZE))
        self.assertTrue(all(len(p.vertices) == 4 for p in obj.data.polygons))
        self.assertGreater(triangle_count(obj), 1600 * 0.6)
        self.assertLess(triangle_count(obj), 1600 * 1.4)


class CheckExtent(unittest.TestCase):
    def test_a_garment_that_keeps_its_size_passes(self):
        check_extent('jacket', (0.82, 0.4, 1.5), (0.81, 0.39, 1.45))

    def test_a_garment_that_shrinks_on_any_axis_stops_the_step(self):
        with self.assertRaises(GarmentCollapsed):
            check_extent('jacket', (0.82, 0.4, 1.5), (0.27, 0.25, 0.96))


class WireMaps(unittest.TestCase):
    def test_base_colour_normal_and_packed_maps_survive_a_gltf_round_trip(self):
        reset_scene()
        obj = sphere('pants', segments=16)
        material = bpy.data.materials.new('pants')
        material.use_nodes = True
        obj.data.materials.append(material)
        base = bpy.data.images.new('pants_base', SIZE, SIZE)
        normal = bpy.data.images.new('pants_normal', SIZE, SIZE)
        orm = bpy.data.images.new('pants_orm', SIZE, SIZE)
        for image in (normal, orm):
            image.colorspace_settings.name = 'Non-Color'
        for image in (base, normal, orm):
            image.pack()
        wire_maps(material, base, normal, orm)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'pants.glb'
            bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB')
            reset_scene()
            bpy.ops.import_scene.gltf(filepath=str(path))
        nodes = bpy.data.materials['pants'].node_tree.nodes
        shader = nodes['Principled BSDF']
        self.assertTrue(shader.inputs['Base Color'].links)
        self.assertTrue(shader.inputs['Roughness'].links)
        self.assertTrue(any(n.type == 'NORMAL_MAP' for n in nodes))
        self.assertTrue(any(n.type == 'GROUP' and any(s.name == 'Occlusion' and s.links for s in n.inputs) for n in nodes))



class NormalSizeTest(unittest.TestCase):
    def test_the_head_bakes_its_normals_at_half_its_colour_size(self):
        self.assertEqual(normal_size(SPECS['head']), SPECS['head'].texture // 2)

    def test_other_garments_bake_normals_at_their_colour_size(self):
        self.assertEqual(normal_size(SPECS['jacket']), SPECS['jacket'].texture)


if __name__ == '__main__':
    unittest.main()
