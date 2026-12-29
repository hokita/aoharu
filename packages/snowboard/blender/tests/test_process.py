import functools
import pathlib
import tempfile
import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from rider.model import reset_scene
from rider.rig import bone_layout
from trellis_rider.autorig import rig_from_mesh
from trellis_rider.fixture import build_fixture
from trellis_rider.orient import RIDER_HEIGHT
from trellis_rider.process import TEXTURE_LIMIT, TRIANGLE_TARGET, prepare_body

FRAGMENT_TOP = 0.49


def add_fragment(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.01, matrix=Matrix.Translation((0.3, 0.0, FRAGMENT_TOP)))
    bm.to_mesh(obj.data)
    bm.free()


@functools.cache
def fixture_glb():
    folder = pathlib.Path(tempfile.mkdtemp(prefix='trellis-fixture-'))
    reset_scene()
    obj, _ = build_fixture()
    add_fragment(obj)
    path = folder / 'rider.trellis.glb'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_image_format='WEBP')
    return path


def pieces(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    seen, found = set(), []
    for start in bm.verts:
        if start.index in seen:
            continue
        stack, piece = [start], 0
        seen.add(start.index)
        while stack:
            vert = stack.pop()
            piece += 1
            for edge in vert.link_edges:
                other = edge.other_vert(vert)
                if other.index not in seen:
                    seen.add(other.index)
                    stack.append(other)
        found.append(piece)
    bm.free()
    return found


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


class PrepareBodyTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        path = fixture_glb()
        reset_scene()
        cls.body = prepare_body(path)
        cls.points = np.array([v.co for v in cls.body.data.vertices])

    def test_one_mesh_named_body_with_its_one_material(self):
        meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
        self.assertEqual(meshes, [self.body])
        self.assertEqual(len(self.body.data.materials), 1)

    def test_stands_at_rider_height_on_the_ground(self):
        self.assertAlmostEqual(self.points[:, 2].min(), 0.0, places=4)
        self.assertAlmostEqual(self.points[:, 2].max(), RIDER_HEIGHT, places=4)

    def test_loose_fragments_are_gone(self):
        self.assertEqual(len(pieces(self.body)), 1)

    def test_fits_the_triangle_and_texture_budget(self):
        self.assertLessEqual(triangles(self.body), TRIANGLE_TARGET)
        self.assertGreater(triangles(self.body), TRIANGLE_TARGET * 0.8)
        for image in bpy.data.images:
            self.assertLessEqual(max(image.size), TEXTURE_LIMIT, image.name)


class RigFromMeshTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        path = fixture_glb()
        reset_scene()
        cls.body = prepare_body(path)
        cls.rig = rig_from_mesh(cls.body)

    def test_has_the_game_skeleton(self):
        self.assertEqual({b.name for b in self.rig.data.bones}, {name for name, *_ in bone_layout()})

    def test_every_vertex_is_weighted(self):
        groups = {g.index: g.name for g in self.body.vertex_groups}
        for v in self.body.data.vertices:
            total = sum(g.weight for g in v.groups if groups[g.group] in self.rig.data.bones)
            self.assertGreater(total, 0.0, f'vertex {v.index} at {tuple(v.co)}')

    def test_the_hand_follows_the_hand_bone(self):
        tip = self.rig.data.bones['hand.L'].tail_local
        nearest = min(self.body.data.vertices, key=lambda v: (v.co - tip).length)
        groups = {g.index: g.name for g in self.body.vertex_groups}
        strongest = max(nearest.groups, key=lambda g: g.weight)
        self.assertIn(groups[strongest.group], {'hand.L', 'forearm.L'})


if __name__ == '__main__':
    unittest.main()
