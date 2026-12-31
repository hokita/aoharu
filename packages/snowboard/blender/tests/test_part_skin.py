import unittest

import bmesh
import bpy
from mathutils import Matrix, Vector

from common.scene import reset_scene
from meshy_rider.part_skin import kept_sleeve_share, match_seams, skin_parts, sleeve_share

ARM = [(Vector((0.17, 0, 1.3)), Vector((0.45, 0, 1.3)))]
CORE = [(Vector((0, 0, 1.0)), Vector((0, 0, 1.4)))]
BLEND = 0.06
REACH = 0.03


def strip(name, low, high, weights):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=10, y_segments=10, size=0.05, matrix=Matrix.Identity(4))
    for vert in bm.verts:
        vert.co.z = vert.co.y
        vert.co.y = 0
        vert.co.z = low + (vert.co.z + 0.05) / 0.1 * (high - low)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for bone, weight in weights.items():
        obj.vertex_groups.new(name=bone).add(range(len(mesh.vertices)), weight, 'REPLACE')
    return obj


def weights_of(obj, index):
    names = {g.index: g.name for g in obj.vertex_groups}
    return {names[g.group]: round(g.weight, 4) for g in obj.data.vertices[index].groups if g.weight > 1e-4}


class SleeveShare(unittest.TestCase):
    def test_full_near_the_arm_none_near_the_spine_half_between(self):
        self.assertAlmostEqual(sleeve_share(Vector((0.4, 0, 1.3)), ARM, CORE, BLEND), 1.0)
        self.assertAlmostEqual(sleeve_share(Vector((0.02, 0, 1.2)), ARM, CORE, BLEND), 0.0)
        middle = Vector((0.085, 0, 1.3 + 0.0))
        self.assertAlmostEqual(sleeve_share(middle, ARM, CORE, BLEND), 0.5, places=2)


class KeptSleeveShare(unittest.TestCase):
    def test_the_torso_band_wins_by_the_shoulder(self):
        self.assertAlmostEqual(kept_sleeve_share(1.0, block=1.0, along=0.2), 0.0)

    def test_the_sleeve_keeps_its_heat_by_the_elbow_even_inside_the_band(self):
        self.assertAlmostEqual(kept_sleeve_share(1.0, block=1.0, along=1.0), 1.0)

    def test_outside_the_band_the_sleeve_share_is_unchanged(self):
        self.assertAlmostEqual(kept_sleeve_share(0.4, block=0.0, along=0.2), 0.4)


class MatchSeams(unittest.TestCase):
    def setUp(self):
        reset_scene()

    def test_inner_edge_takes_the_outer_weights_and_fades_back_beyond_the_reach(self):
        outer = strip('jacket', 1.0, 1.1, {'Spine': 1.0})
        inner = strip('pants', 0.9, 1.0, {'Hips': 1.0})
        match_seams(inner, [outer], REACH)
        top = max(range(len(inner.data.vertices)), key=lambda i: inner.data.vertices[i].co.z)
        bottom = min(range(len(inner.data.vertices)), key=lambda i: inner.data.vertices[i].co.z)
        self.assertEqual(weights_of(inner, top), {'Spine': 1.0})
        self.assertEqual(weights_of(inner, bottom), {'Hips': 1.0})

    def test_weights_stay_normalised(self):
        outer = strip('jacket', 1.0, 1.1, {'Spine': 1.0})
        inner = strip('pants', 0.9, 1.0, {'Hips': 1.0})
        match_seams(inner, [outer], REACH)
        for vert in inner.data.vertices:
            self.assertAlmostEqual(sum(g.weight for g in vert.groups), 1.0, places=4)


RIG = {
    'mixamorig:Hips': (None, (0, 0, 0.9), (0, 0, 1.0)),
    'mixamorig:Spine': ('mixamorig:Hips', (0, 0, 1.0), (0, 0, 1.15)),
    'mixamorig:Spine1': ('mixamorig:Spine', (0, 0, 1.15), (0, 0, 1.3)),
    'mixamorig:Neck': ('mixamorig:Spine1', (0, 0, 1.3), (0, 0, 1.38)),
    'mixamorig:Head': ('mixamorig:Neck', (0, 0, 1.38), (0, 0, 1.5)),
    'mixamorig:HeadTop_End': ('mixamorig:Head', (0, 0, 1.5), (0, 0, 1.55)),
    'mixamorig:LeftArm': ('mixamorig:Spine1', (0.17, 0, 1.3), (0.45, 0, 1.3)),
    'mixamorig:LeftForeArm': ('mixamorig:LeftArm', (0.45, 0, 1.3), (0.7, 0, 1.3)),
    'mixamorig:LeftUpLeg': ('mixamorig:Hips', (0.1, 0, 0.9), (0.1, 0, 0.5)),
    'mixamorig:LeftLeg': ('mixamorig:LeftUpLeg', (0.1, 0, 0.5), (0.1, 0, 0.1)),
    'headfront': ('mixamorig:Head', (0, -0.1, 1.45), (0, -0.15, 1.45)),
}


def rig():
    data = bpy.data.armatures.new('Armature')
    obj = bpy.data.objects.new('Armature', data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, head, tail) in RIG.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj


def tube(name, centre, radius, low, high, axis='Z'):
    bm = bmesh.new()
    depth = high - low
    rotate = Matrix.Rotation(1.5708, 4, 'Y') if axis == 'X' else Matrix.Identity(4)
    place = Matrix.Translation(centre) @ rotate @ Matrix.Translation((0, 0, low + depth / 2))
    bmesh.ops.create_cone(bm, cap_ends=False, segments=16, radius1=radius, radius2=radius, depth=depth, matrix=place)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > depth / 2], cuts=7)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


class SkinParts(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = rig()
        self.parts = {
            'jacket': tube('jacket', (0, 0, 0), 0.15, 0.95, 1.3),
            'pants': tube('pants', (0.1, 0, 0), 0.15, 0.5, 0.95),
        }
        skin_parts(self.rig, self.parts)

    def test_every_vertex_has_up_to_four_normalised_influences(self):
        for part in self.parts.values():
            for vert in part.data.vertices:
                self.assertGreaterEqual(len(vert.groups), 1)
                self.assertLessEqual(len(vert.groups), 4)
                self.assertAlmostEqual(sum(g.weight for g in vert.groups), 1.0, places=4)

    def test_every_part_follows_the_rig(self):
        for part in self.parts.values():
            self.assertIs(part.find_armature(), self.rig)

    def test_tip_bones_and_markers_move_nothing(self):
        for part in self.parts.values():
            names = {g.name for g in part.vertex_groups if any(g.index == e.group and e.weight > 0 for v in part.data.vertices for e in v.groups)}
            self.assertNotIn('mixamorig:HeadTop_End', names)
            self.assertNotIn('headfront', names)


if __name__ == '__main__':
    unittest.main()
