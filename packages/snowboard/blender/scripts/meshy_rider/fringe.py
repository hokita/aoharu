import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from .face_region import LANDMARKS

CUT_ABOVE_EYES = 0.010
SIGHT_ELEVATION = math.radians(35)
SIGHT_AZIMUTHS = (-30, 0, 30)
SIGHT_STEPS = 4
FOLD_DEPTH = 0.004
BAND_MARGIN = 0.03
BAND_FADE = 0.015
BEHIND_EYES = 0.05
FACE_CLEARANCE = 0.002
FACE_REACH = 0.3
SETTLE_PASSES = 4
FORWARD = Vector((0.0, -1.0, 0.0))
EYES = ('right_eye', 'left_eye')


def sight_directions():
    elevations = [SIGHT_ELEVATION * step / (SIGHT_STEPS - 1) for step in range(SIGHT_STEPS)]
    return [Vector((math.cos(e) * math.sin(math.radians(a)), -math.cos(e) * math.cos(math.radians(a)), math.sin(e))) for a in SIGHT_AZIMUTHS for e in elevations]


def smoothstep(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def band_weight(x, low, high):
    return smoothstep(min((x - (low - BAND_FADE)) / BAND_FADE, ((high + BAND_FADE) - x) / BAND_FADE))


def trimmed_point(point, surface, cut, eye_front, weight):
    rise = math.tan(SIGHT_ELEVATION) / math.cos(math.radians(max(SIGHT_AZIMUTHS)))
    height = point.z
    settled = point.copy()
    for _ in range(SETTLE_PASSES):
        line = cut + max(0.0, eye_front - settled.y) * rise
        if height >= line:
            return settled
        folded = line - FOLD_DEPTH * (1 - math.exp(-(line - height) / FOLD_DEPTH))
        settled.z = height + weight * (folded - height)
        hit = surface.ray_cast(settled, FORWARD, FACE_REACH)
        if hit[0] is None:
            return settled
        settled.y -= hit[3] + FACE_CLEARANCE
    return settled


def trim_fringe(hair, face, landmarks=LANDMARKS):
    eyes = np.array([landmarks[name] for name in EYES])
    cut = eyes[:, 2].max() + CUT_ABOVE_EYES
    eye_front = eyes[:, 1].min()
    low, high = eyes[:, 0].min() - BAND_MARGIN, eyes[:, 0].max() + BAND_MARGIN
    surface = BVHTree.FromObject(face, bpy.context.evaluated_depsgraph_get())
    to_local = hair.matrix_world.inverted()
    trimmed = 0
    for vertex in hair.data.vertices:
        point = hair.matrix_world @ vertex.co
        weight = band_weight(point.x, low, high)
        if point.y > eye_front + BEHIND_EYES or weight <= 0.0:
            continue
        settled = trimmed_point(point, surface, cut, eye_front, weight)
        if settled != point:
            vertex.co = to_local @ settled
            trimmed += 1
    hair.data.update()
    return trimmed


EYE_SPREAD = (-0.01, 0.0, 0.01)
LID_SPREAD = (-0.003, 0.003)
SIGHT_START = 0.001
SIGHT_REACH = 0.5


def posed_surface(obj):
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    points = np.array([(obj.matrix_world @ vertex.co)[:] for vertex in mesh.vertices])
    polygons = [tuple(polygon.vertices) for polygon in mesh.polygons]
    evaluated.to_mesh_clear()
    return points, polygons


def piece_of(polygons, count, seed):
    neighbours = [[] for _ in range(count)]
    for polygon in polygons:
        for a, b in zip(polygon, polygon[1:] + polygon[:1]):
            neighbours[a].append(b)
            neighbours[b].append(a)
    seen, stack = {seed}, [seed]
    while stack:
        for other in neighbours[stack.pop()]:
            if other not in seen:
                seen.add(other)
                stack.append(other)
    return seen


def eye_clear_shares(head, landmarks=LANDMARKS):
    points, polygons = posed_surface(head)
    nearest = {name: int(np.argmin(np.linalg.norm(points - np.array(landmarks[name]), axis=1))) for name in EYES}
    face = piece_of(polygons, len(points), nearest[EYES[0]])
    hair = [polygon for polygon in polygons if polygon[0] not in face]
    tree = BVHTree.FromPolygons([tuple(p) for p in points], hair)
    shares = {}
    for name, index in nearest.items():
        eye = Vector(points[index])
        starts = [eye + Vector((dx, 0.0, dz)) for dx in EYE_SPREAD for dz in LID_SPREAD]
        clear = [tree.ray_cast(start + d * SIGHT_START, d, SIGHT_REACH)[0] is None for start in starts for d in sight_directions()]
        shares[name] = sum(clear) / len(clear)
    return shares
