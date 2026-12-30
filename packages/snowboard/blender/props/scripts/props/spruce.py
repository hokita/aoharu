import math
import random
from typing import NamedTuple

import bmesh

from props.branches import BARK_TOP, NEEDLE_COLUMN, NOTCH_REACH, SNOW_COLUMNS, branch_material, column_u, radial_v
from props.paint import finish, linear

SEED = 7


class Detail(NamedTuple):
    name: str
    whorls: int
    branches: int


NEAR = Detail('spruce', 11, 10)
FAR = Detail('spruce_far', 5, 5)
HEIGHT = 6.9
TRUNK_BASE = 0.2
TRUNK_SIDES = 6
TOP_SIDES = 5
FIRST_WHORL = 0.9
CROWN = 2.15
DROOP = 0.7
THICKNESS = 0.35
LIT = (1.0, 1.0, 1.0, 1.0)
UNDERSIDE = linear('8c968c')
INNER_SHADE = 0.82
HEAVY_SNOW_BELOW = 1.8
HEAVY_DROOP = 1.3
LOPSIDED = 0.16
SHORT_BRANCH = (0.12, 0.7)
LOWEST_TIP = 0.15


def whorl_spacing(detail):
    return (HEIGHT - 0.7 - FIRST_WHORL) / (detail.whorls - 1)


def tier_depth(detail):
    return whorl_spacing(detail) / whorl_spacing(NEAR)


def whorl_radius(height):
    rise = (height - FIRST_WHORL) / (HEIGHT - FIRST_WHORL)
    return CROWN * (1 - rise) ** 1.05 + 0.12


class Painter:
    def __init__(self, bm):
        self.bm = bm
        self.uv = bm.loops.layers.uv.new('UVMap')
        self.col = bm.loops.layers.float_color.new('Col')

    def face(self, verts, uvs, colour):
        face = self.bm.faces.new(verts)
        for loop, uv in zip(face.loops, uvs):
            loop[self.uv].uv = uv
            loop[self.col] = colour
        return face


def fan_uvs(column, notch_first):
    crown = (column_u(column, 0.75 if notch_first else 0.25), radial_v(0.0))
    tip_u = 1.0 if notch_first else 0.0
    notch = (column_u(column, 0.5), radial_v(NOTCH_REACH))
    tip = (column_u(column, tip_u), radial_v(1.0))
    return (crown, notch, tip) if notch_first else (crown, tip, notch)


def add_trunk(painter):
    rings = []
    for z, radius in ((0.0, TRUNK_BASE), (HEIGHT * 0.92, 0.03)):
        rings.append([painter.bm.verts.new((radius * math.cos(a), radius * math.sin(a), z))
                      for a in (2 * math.pi * i / TRUNK_SIDES for i in range(TRUNK_SIDES))])
    for i in range(TRUNK_SIDES):
        j = (i + 1) % TRUNK_SIDES
        u0, u1 = (column_u(NEEDLE_COLUMN, k / TRUNK_SIDES) for k in (i, i + 1))
        painter.face((rings[0][i], rings[0][j], rings[1][j], rings[1][i]),
                     ((u0, 0.0), (u1, 0.0), (u1, BARK_TOP), (u0, BARK_TOP)), LIT)


def add_whorl(painter, detail, height, twist, lean, rng):
    bm = painter.bm
    radius = whorl_radius(height)
    depth = tier_depth(detail)
    crown = bm.verts.new((0.0, 0.0, height + depth * THICKNESS * (0.6 + radius / CROWN)))
    core = bm.verts.new((0.0, 0.0, height - THICKNESS * 0.4))
    rim = []
    branches = detail.branches
    laden = HEAVY_DROOP if height < HEAVY_SNOW_BELOW else 1.0
    for i in range(branches * 2):
        tip = i % 2 == 0
        angle = twist + math.pi * i / branches + rng.uniform(-0.12, 0.12)
        reach = radius * (rng.uniform(0.9, 1.1) if tip else rng.uniform(0.55, 0.68))
        reach *= 1 + LOPSIDED * math.cos(angle - lean)
        if tip and rng.random() < SHORT_BRANCH[0]:
            reach *= SHORT_BRANCH[1]
        drop = laden * depth * DROOP * reach / CROWN * (1.0 if tip else 0.5) + rng.uniform(0.0, 0.1)
        z = max(height - drop, LOWEST_TIP)
        rim.append(bm.verts.new((reach * math.cos(angle), reach * math.sin(angle), z)))
    shade = INNER_SHADE + (1 - INNER_SHADE) * radius / CROWN
    lit = (shade, shade, shade, 1.0)
    for i, vert in enumerate(rim):
        after = rim[(i + 1) % len(rim)]
        notch_first = i % 2 == 1
        column = snow_column(rng, (crown, vert, after))
        painter.face((crown, vert, after), fan_uvs(column, notch_first), lit)
        painter.face((core, after, vert), fan_uvs(NEEDLE_COLUMN, not notch_first), UNDERSIDE)


def snow_column(rng, verts):
    centre = sum(v.co.z for v in verts) / len(verts)
    if centre < HEAVY_SNOW_BELOW:
        return len(SNOW_COLUMNS) - 1
    return rng.randrange(len(SNOW_COLUMNS))


def add_top(painter):
    bm = painter.bm
    tip = bm.verts.new((0.0, 0.0, HEIGHT))
    ring = [bm.verts.new((0.18 * math.cos(a), 0.18 * math.sin(a), HEIGHT - 0.7))
            for a in (2 * math.pi * i / TOP_SIDES for i in range(TOP_SIDES))]
    column = len(SNOW_COLUMNS) - 1
    for i in range(TOP_SIDES):
        painter.face((tip, ring[i], ring[(i + 1) % TOP_SIDES]), fan_uvs(column, False), LIT)


def build_spruce(detail):
    rng = random.Random(SEED)
    bm = bmesh.new()
    painter = Painter(bm)
    add_trunk(painter)
    lean = rng.uniform(0, 2 * math.pi)
    for w in range(detail.whorls):
        height = FIRST_WHORL + whorl_spacing(detail) * w
        add_whorl(painter, detail, height, w * 0.61, lean, rng)
    add_top(painter)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(bm, detail.name, [branch_material(detail.name)])
