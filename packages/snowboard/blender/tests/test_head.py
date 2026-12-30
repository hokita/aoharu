import pathlib
import tempfile
import unittest

import bmesh
import bpy
from mathutils import Matrix, Vector

from meshy_rider.head import (
    HeadPlacement,
    graft_head,
    remove_old_head,
    remove_helmet,
)
from meshy_rider.fixture import export_head
from common.scene import reset_scene

BLUE = (0.3, 0.45, 0.7, 1.0)
SKIN = (0.75, 0.65, 0.6, 1.0)
BONES = {
    'Spine': (None, (0, 0, 1.0), (0, 0, 1.33)),
    'Neck': ('Spine', (0, 0, 1.33), (0, 0, 1.41)),
    'Head': ('Neck', (0, 0, 1.41), (0, 0, 1.65)),
}
PLACEMENT = HeadPlacement(scale=0.5, offset=(0.0, 0.0, 1.5))


def build_armature():
    data = bpy.data.armatures.new('Armature')
    rig = bpy.data.objects.new('Armature', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, head, tail) in BONES.items():
        bone = data.edit_bones.new(f'mixamorig:{name}')
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[f'mixamorig:{parent}']
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def two_colour_material():
    image = bpy.data.images.new('base', 2, 1)
    image.pixels.foreach_set([*BLUE, *SKIN])
    material = bpy.data.materials.new('Material_0')
    material.use_nodes = True
    texture = material.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    shader = material.node_tree.nodes['Principled BSDF']
    material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    return material


PARTS = {
    'torso': ('Spine', (0, 0, 1.15), 0.2, BLUE),
    'collar': ('headfront', (0.2, -0.1, 1.22), 0.04, BLUE),
    'chin': ('headfront', (-0.2, -0.1, 1.22), 0.04, SKIN),
    'face': ('Head', (0, 0, 1.45), 0.08, SKIN),
    'helmet': ('Head', (0, 0, 1.62), 0.1, BLUE),
    'fleck': ('Neck', (0.08, 0, 1.42), 0.005, BLUE),
}


def build_body(rig):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    group_of_vertex = []
    for group, centre, size, colour in PARTS.values():
        made = bmesh.ops.create_cube(bm, size=size, matrix=Matrix.Translation(centre))['verts']
        group_of_vertex += [group] * len(made)
        u = 0.25 if colour == BLUE else 0.75
        for face in {f for v in made for f in v.link_faces}:
            for loop in face.loops:
                loop[uv].uv = (u, 0.5)
    mesh = bpy.data.meshes.new('Mesh_0')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(two_colour_material())
    body = bpy.data.objects.new('Mesh_0', mesh)
    bpy.context.scene.collection.objects.link(body)
    names = {'Spine': 'mixamorig:Spine', 'Neck': 'mixamorig:Neck', 'Head': 'mixamorig:Head'}
    for index, group in enumerate(group_of_vertex):
        name = names.get(group, group)
        target = body.vertex_groups.get(name) or body.vertex_groups.new(name=name)
        target.add([index], 1.0, 'REPLACE')
    body.parent = rig
    body.modifiers.new('Armature', 'ARMATURE').object = rig
    return body


def centres(obj):
    return [obj.matrix_world @ p.center for p in obj.data.polygons]


def has_part(obj, part):
    _, centre, size, _ = PARTS[part]
    return any((c - Vector(centre)).length < size for c in centres(obj))


def head_glb():
    reset_scene()
    path = pathlib.Path(tempfile.mkdtemp(prefix='head-')) / 'head.glb'
    export_head(path)
    reset_scene()
    return path


class RemoveHelmetTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_armature()
        self.body = build_body(self.rig)

    def test_removes_the_head_faces_above_the_rim_and_keeps_the_face_for_the_next_step(self):
        remove_helmet(self.body)
        self.assertFalse(has_part(self.body, 'helmet'))
        self.assertTrue(has_part(self.body, 'face'))
        self.assertEqual([o.name for o in bpy.data.objects if o.type == 'MESH'], ['Mesh_0'])


class RemoveOldHeadTest(unittest.TestCase):
    def setUp(self):
        reset_scene()
        self.rig = build_armature()
        self.body = build_body(self.rig)
        remove_helmet(self.body)
        remove_old_head(self.body)

    def test_removes_the_face_and_keeps_the_torso(self):
        self.assertFalse(has_part(self.body, 'face'))
        self.assertTrue(has_part(self.body, 'torso'))

    def test_keeps_the_blue_collar_front_and_removes_the_skin_in_the_same_group(self):
        self.assertTrue(has_part(self.body, 'collar'))
        self.assertFalse(has_part(self.body, 'chin'))

    def test_drops_tiny_loose_pieces_at_collar_height(self):
        self.assertFalse(has_part(self.body, 'fleck'))


class GraftHeadTest(unittest.TestCase):
    def setUp(self):
        path = head_glb()
        self.rig = build_armature()
        self.head = graft_head(self.rig, path, PLACEMENT)

    def test_places_the_head_by_scale_and_offset_on_the_rig(self):
        self.assertEqual(self.head.name, 'head')
        self.assertIs(self.head.parent, self.rig)
        self.assertEqual(self.head.modifiers[0].object, self.rig)
        top = max(v.co.z for v in self.head.data.vertices)
        self.assertAlmostEqual(top, 1.5 + 0.2 * PLACEMENT.scale, places=3)

    def test_extends_the_open_bottom_down_into_the_collar(self):
        bottom = min(v.co.z for v in self.head.data.vertices)
        self.assertLess(bottom, 1.5 - 0.15 * PLACEMENT.scale - 0.05)

    def test_weights_the_skull_to_the_head_and_the_low_neck_to_the_neck_bone(self):
        head = self.head.vertex_groups['mixamorig:Head'].index
        neck = self.head.vertex_groups['mixamorig:Neck'].index

        def weight(vertex, group):
            return next((g.weight for g in vertex.groups if g.group == group), 0.0)

        verts = self.head.data.vertices
        top = max(verts, key=lambda v: v.co.z)
        low = min(verts, key=lambda v: v.co.z)
        self.assertEqual(weight(top, head), 1.0)
        self.assertEqual(weight(low, neck), 1.0)
        for vertex in verts:
            self.assertAlmostEqual(weight(vertex, head) + weight(vertex, neck), 1.0, places=5)
