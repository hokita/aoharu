import math
from typing import NamedTuple

import bmesh
from mathutils import Vector

from props.branches import BARK_TOP, NEEDLE_COLUMN, branch_material, column_u
from props.paint import finish
from props.spruce import HEIGHT

LIT = (1.0, 1.0, 1.0, 1.0)
GOLDEN_ANGLE = math.pi * (3 - math.sqrt(5))
TRUNK_SIDES = 6
TRUNK_BASE = 0.17
TRUNK_TOP = 0.025
TOP = HEIGHT * 0.97
FIRST_BRANCH = 1.6
LAST_BRANCH = HEIGHT * 0.9
CROWN = 2.1
CROWN_TIP = 0.35
RISE = 0.4
BRANCH_SIDES = 3
BRANCH_BASE = 0.06
BRANCH_MID = 0.03


class Detail(NamedTuple):
    name: str
    branches: int
    trunk_rings: int


NEAR = Detail('larch', 24, 3)
FAR = Detail('larch_far', 8, 2)


def bark_uv(around, up):
    return (column_u(NEEDLE_COLUMN, around), BARK_TOP * min(max(up, 0.0), 1.0))


class Bark:
    def __init__(self, bm):
        self.bm = bm
        self.uv = bm.loops.layers.uv.new('UVMap')
        self.col = bm.loops.layers.float_color.new('Col')

    def face(self, verts, uvs):
        face = self.bm.faces.new(verts)
        for loop, uv in zip(face.loops, uvs):
            loop[self.uv].uv = uv
            loop[self.col] = LIT
        return face


def ring(bm, centre, radius, sides, along):
    across = along.orthogonal().normalized()
    other = along.cross(across).normalized()
    return [bm.verts.new(centre + radius * (math.cos(a) * across + math.sin(a) * other))
            for a in (2 * math.pi * i / sides for i in range(sides))]


def tube(bark, rings, tip=None):
    sides = len(rings[0])
    for level, (low, high) in enumerate(zip(rings, rings[1:])):
        v0, v1 = level / len(rings), (level + 1) / len(rings)
        for i in range(sides):
            j = (i + 1) % sides
            u0, u1 = i / sides, (i + 1) / sides
            bark.face((low[i], low[j], high[j], high[i]),
                      (bark_uv(u0, v0), bark_uv(u1, v0), bark_uv(u1, v1), bark_uv(u0, v1)))
    if tip is None:
        return
    last = rings[-1]
    for i in range(sides):
        j = (i + 1) % sides
        bark.face((last[i], last[j], tip), (bark_uv(i / sides, 0.8), bark_uv((i + 1) / sides, 0.8), bark_uv(0.5, 1.0)))


def add_trunk(bark, detail):
    up = Vector((0.0, 0.0, 1.0))
    rings = []
    for level in range(detail.trunk_rings):
        t = level / (detail.trunk_rings - 1)
        radius = TRUNK_BASE + (TRUNK_TOP - TRUNK_BASE) * t
        rings.append(ring(bark.bm, Vector((0.0, 0.0, TOP * t * 0.96)), radius, TRUNK_SIDES, up))
    tube(bark, rings, bark.bm.verts.new((0.0, 0.0, TOP)))


def branch_reach(height):
    rise = (height - FIRST_BRANCH) / (LAST_BRANCH - FIRST_BRANCH)
    return CROWN * (1 - rise) ** 1.1 + CROWN_TIP


def add_branch(bark, height, angle):
    reach = branch_reach(height)
    out = Vector((math.cos(angle), math.sin(angle), 0.0))
    base = Vector((0.0, 0.0, height))
    mid = base + out * reach * 0.55 + Vector((0.0, 0.0, RISE * reach * 0.3))
    tip = base + out * reach + Vector((0.0, 0.0, RISE * reach))
    first = ring(bark.bm, base, BRANCH_BASE, BRANCH_SIDES, (mid - base).normalized())
    second = ring(bark.bm, mid, BRANCH_MID, BRANCH_SIDES, (tip - mid).normalized())
    tube(bark, [first, second], bark.bm.verts.new(tip))


def build_larch(detail):
    bm = bmesh.new()
    bark = Bark(bm)
    add_trunk(bark, detail)
    for i in range(detail.branches):
        height = FIRST_BRANCH + (LAST_BRANCH - FIRST_BRANCH) * i / max(detail.branches - 1, 1)
        add_branch(bark, height, i * GOLDEN_ANGLE)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for face in bm.faces:
        face.smooth = True
    return finish(bm, detail.name, [branch_material(detail.name)])
