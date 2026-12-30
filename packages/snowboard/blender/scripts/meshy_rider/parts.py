from dataclasses import dataclass

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from .palette import KEEP, load_palette, part_of
from .regions import (
    above_tips, closed_selection, cut_faces, face_labels, face_neighbours, head_faces, largest_island, without_specks,
)
from .uv import base_colour_image

HEAD = 'Head'
HAIR = ('hair', 'tips')
NOT_HAIR = ('skin', 'jacket', 'accent')
NOT_FACE = ('jacket', 'accent')
JACKET_COLOURS = ('jacket', 'accent')
CLOSE_RINGS = 2
TIPS_FLOOR_PERCENTILE = 5
HEM_PERCENTILE = 3
BOOT_TOP_PERCENTILE = 97
CUFF_PERCENTILE = 3
SPECK_SHARE = 0.01
SNAP = 1e-5
UP = Vector((0.0, 0.0, 1.0))
DOWN = Vector((0.0, 0.0, -1.0))


@dataclass(frozen=True)
class Cut:
    garment: str
    point: Vector
    normal: Vector
    parts: set

    def beyond(self, position):
        return (position - self.point).dot(self.normal) > 0


def srgb_pixels(image):
    width, height = image.size
    return np.array(image.pixels[:], np.float32).reshape(height, width, 4)[..., :3]


def part_palette():
    regions = load_palette()['regions']
    return {**{name: code for name, code in regions.items() if name != 'gloves'}, **KEEP}


def painted_labels(body):
    return face_labels(body, srgb_pixels(base_colour_image(body)), part_palette())


def hair_faces(body, labels):
    closed = closed_selection(body, [index for index in head_faces(body) if labels[index] in HAIR], CLOSE_RINGS)
    trimmed = {index: labels[index] for index in closed if labels[index] not in NOT_HAIR}
    return closed_selection(body, above_tips(body, trimmed, TIPS_FLOOR_PERCENTILE), 0)


def face_faces(body, labels, hair):
    candidates = [index for index in head_faces(body) if index not in hair and labels[index] not in NOT_FACE]
    return closed_selection(body, candidates, 0)


def parts_by_face(obj):
    names = {group.index: part_of(group.name) for group in obj.vertex_groups}
    vertices = obj.data.vertices
    parts = {}
    for face in obj.data.polygons:
        weights = {}
        for index in face.vertices:
            for slot in vertices[index].groups:
                weights[names[slot.group]] = weights.get(names[slot.group], 0.0) + slot.weight
        parts[face.index] = max(weights, key=weights.get) if weights else None
    return parts


def bisect(obj, cut):
    parts = parts_by_face(obj)
    edit = bmesh.new()
    edit.from_mesh(obj.data)
    faces = [face for face in edit.faces if parts[face.index] in cut.parts]
    edges = {edge for face in faces for edge in face.edges}
    verts = {vert for face in faces for vert in face.verts}
    bmesh.ops.bisect_plane(edit, geom=[*verts, *edges, *faces], dist=SNAP, plane_co=cut.point, plane_no=cut.normal)
    edit.to_mesh(obj.data)
    edit.free()


def split_garments(obj, cuts, rest):
    for cut in cuts:
        bisect(obj, cut)
    parts = parts_by_face(obj)
    garments = {}
    for face in obj.data.polygons:
        garment = next((cut.garment for cut in cuts if parts[face.index] in cut.parts and cut.beyond(face.center)), rest)
        garments.setdefault(garment, []).append(face.index)
    return garments


def level_cut(garment, heights, percentile, normal, parts):
    if not heights:
        return None
    return Cut(garment, Vector((0.0, 0.0, float(np.percentile(heights, percentile)))), normal, parts)


def wrist_cut(forearm, hand, hand_points, percentile):
    if not hand_points:
        return None
    axis = (hand - forearm).normalized()
    reach = float(np.percentile([(point - hand).dot(axis) for point in hand_points], percentile))
    return Cut('gloves', hand + axis * reach, axis, {'hands', 'torso'})


def bone_named(rig, name):
    return next(bone for bone in rig.data.bones if bone.name.split(':')[-1] == name)


def bone_head(rig, name):
    return rig.matrix_world @ bone_named(rig, name).head_local


def garment_cuts(rig, clothes, labels):
    polygons = clothes.data.polygons
    parts = parts_by_face(clothes)
    core = largest_island([index for index, label in labels.items() if label in JACKET_COLOURS], face_neighbours(clothes))
    boots = [polygons[index].center.z for index, label in labels.items() if label == 'boots' and parts[index] in ('feet', 'legs')]
    cuts = []
    for side in ('Left', 'Right'):
        hand = bone_head(rig, f'{side}Hand')
        points = [face.center for face in polygons if parts[face.index] == 'hands' and (face.center.x > 0) == (hand.x > 0)]
        cuts.append(wrist_cut(bone_head(rig, f'{side}ForeArm'), hand, points, CUFF_PERCENTILE))
    cuts.append(level_cut('boots', boots, BOOT_TOP_PERCENTILE, DOWN, {'feet', 'legs'}))
    cuts.append(level_cut('jacket', [polygons[index].center.z for index in core], HEM_PERCENTILE, UP, {'torso', 'legs', 'head'}))
    return [cut for cut in cuts if cut]


def bind_to_bone(obj, bone):
    obj.vertex_groups.clear()
    obj.vertex_groups.new(name=bone).add(range(len(obj.data.vertices)), 1.0, 'REPLACE')


def attach(part, rig):
    world = part.matrix_world.copy()
    part.parent = rig
    part.matrix_world = world
    part.modifiers.new('Armature', 'ARMATURE').object = rig
    return part


def split_parts(rig, body):
    labels = painted_labels(body)
    hair = hair_faces(body, labels)
    face = face_faces(body, labels, set(hair))
    taken = {*hair, *face}
    regions = {'hair': (body, hair), 'face': (body, face)}
    clothes = cut_faces(body, [f.index for f in body.data.polygons if f.index not in taken], 'clothes')
    garments = split_garments(clothes, garment_cuts(rig, clothes, painted_labels(clothes)), 'pants')
    for name, faces in garments.items():
        regions[name] = (clothes, without_specks(clothes, faces, SPECK_SHARE))
    parts = {name: attach(cut_faces(source, faces, name), rig) for name, (source, faces) in regions.items() if faces}
    for name in ('hair', 'face'):
        if name in parts:
            bind_to_bone(parts[name], bone_named(rig, HEAD).name)
    for obj in (body, clothes):
        bpy.data.objects.remove(obj)
    return parts
