import tempfile
import unittest
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

from common.scene import reset_scene
from meshy_rider.fixture import build_rig
from meshy_rider.source_mesh import bake_detail, merge_seams, reduce, register, swap_body

MAP_SIZE = 32
FINE_SEGMENTS = 48
COARSE_SEGMENTS = 12
TRIANGLE_TARGET = 300


def material_with_maps():
    material = bpy.data.materials.new('Material_0')
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    colour = bpy.data.images.new('colour', MAP_SIZE, MAP_SIZE)
    colour.pack()
    normal = bpy.data.images.new('normal', MAP_SIZE, MAP_SIZE)
    normal.colorspace_settings.name = 'Non-Color'
    normal.pixels.foreach_set((0.5, 0.5, 1.0, 1.0) * MAP_SIZE * MAP_SIZE)
    normal.pack()
    base = nodes.new('ShaderNodeTexImage')
    base.image = colour
    links.new(base.outputs['Color'], nodes['Principled BSDF'].inputs['Base Color'])
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = normal
    normal_map = nodes.new('ShaderNodeNormalMap')
    links.new(texture.outputs['Color'], normal_map.inputs['Color'])
    links.new(normal_map.outputs['Normal'], nodes['Principled BSDF'].inputs['Normal'])
    return material


def split_at_uv_seams(bm, uv_layer):
    seams = []
    for edge in bm.edges:
        if len(edge.link_loops) != 2:
            continue
        first, second = edge.link_loops
        if (first[uv_layer].uv - second.link_loop_next[uv_layer].uv).length > 1e-6 or (
            first.link_loop_next[uv_layer].uv - second[uv_layer].uv
        ).length > 1e-6:
            seams.append(edge)
    bmesh.ops.split_edges(bm, edges=seams)


def sphere(name, segments, radius=1.0, centre=(0, 0, 0), split=False):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    bmesh.ops.create_uvsphere(
        bm, u_segments=segments, v_segments=segments // 2, radius=radius, calc_uvs=True,
        matrix=Matrix.Translation(centre),
    )
    if split:
        split_at_uv_seams(bm, uv_layer)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material_with_maps())
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def bounds(obj):
    points = [obj.matrix_world @ v.co for v in obj.data.vertices]
    return Vector(min(p[i] for p in points) for i in range(3)), Vector(max(p[i] for p in points) for i in range(3))


def open_edges(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    count = sum(1 for edge in bm.edges if edge.is_boundary)
    bm.free()
    return count


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


class RegisterTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_the_source_lands_on_the_target_bounds(self):
        target = sphere('target', COARSE_SEGMENTS, radius=0.8, centre=(0.1, -0.2, 0.8))
        source = sphere('source', FINE_SEGMENTS, radius=2.5, centre=(3, 4, -1))
        register(source, target)
        (low, high), (want_low, want_high) = bounds(source), bounds(target)
        for got, want in zip(list(low) + list(high), list(want_low) + list(want_high)):
            self.assertAlmostEqual(got, want, delta=0.01)


class MergeSeamsTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_a_mesh_split_at_its_uv_seams_closes_and_keeps_its_uvs(self):
        source = sphere('source', FINE_SEGMENTS, split=True)
        uvs_before = sorted(tuple(round(c, 5) for c in loop.uv) for loop in source.data.uv_layers.active.data)
        self.assertGreater(open_edges(source), 0)
        merge_seams(source)
        self.assertEqual(open_edges(source), 0)
        uvs_after = sorted(tuple(round(c, 5) for c in loop.uv) for loop in source.data.uv_layers.active.data)
        self.assertEqual(uvs_after, uvs_before)


class ReduceTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_reduces_to_the_target_without_opening_cracks(self):
        source = sphere('source', FINE_SEGMENTS, split=True)
        merge_seams(source)
        reduce(source, TRIANGLE_TARGET)
        self.assertLessEqual(triangles(source), TRIANGLE_TARGET)
        self.assertGreater(triangles(source), TRIANGLE_TARGET * 0.9)
        self.assertEqual(open_edges(source), 0)
        self.assertTrue(source.data.uv_layers)


class BakeDetailTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_the_low_mesh_gets_its_own_normal_map_baked_from_the_high_mesh(self):
        high = sphere('high', FINE_SEGMENTS)
        low = sphere('low', COARSE_SEGMENTS)
        before = {image.name for image in bpy.data.images}
        bake_detail(high, low, MAP_SIZE)
        nodes = low.data.materials[0].node_tree.nodes
        normal_map = next(node for node in nodes if node.type == 'NORMAL_MAP')
        image = normal_map.inputs['Color'].links[0].from_node.image
        self.assertNotIn(image.name, before)
        self.assertEqual(tuple(image.size), (MAP_SIZE, MAP_SIZE))
        self.assertEqual(image.colorspace_settings.name, 'Non-Color')
        self.assertIsNotNone(image.packed_file)


class SwapBodyTest(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_the_rig_body_takes_the_prepared_mesh_and_stays_bound(self):
        replacement = sphere('prepared', COARSE_SEGMENTS, radius=0.3, centre=(0, 0, 1))
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'prepared.glb'
            bpy.ops.object.select_all(action='DESELECT')
            replacement.select_set(True)
            bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True)
            want = triangles(replacement)
            reset_scene()
            rig = build_rig()
            body = next(child for child in rig.children if child.type == 'MESH')
            swap_body(rig, body, path)
        self.assertEqual(triangles(body), want)
        self.assertIs(body.parent, rig)
        self.assertTrue(any(m.type == 'ARMATURE' and m.object is rig for m in body.modifiers))
        self.assertEqual(len(body.vertex_groups), 0)
        self.assertEqual([o for o in bpy.data.objects if o.type == 'MESH'], [body])


if __name__ == '__main__':
    unittest.main()
