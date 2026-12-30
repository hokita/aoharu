import math
import random
from typing import NamedTuple

import bmesh

from props.paint import finish, linear, paint_faces, vertex_colour_material

SEED = 7


class Detail(NamedTuple):
    name: str
    whorls: int
    branches: int


NEAR = Detail('spruce', 11, 10)
FAR = Detail('spruce_far', 6, 6)
HEIGHT = 6.9
TRUNK_BASE = 0.2
TRUNK_SIDES = 6
FIRST_WHORL = 0.9
CROWN = 2.15
DROOP = 0.55
THICKNESS = 0.35
SNOW_LINE = 0.45
NEEDLES = linear('1e3b2a')
NEEDLES_DEEP = linear('142a1e')
SNOW = linear('f1f5fc')
BARK = linear('4a3528')


def whorl_radius(height):
    rise = (height - FIRST_WHORL) / (HEIGHT - FIRST_WHORL)
    return CROWN * (1 - rise) ** 1.05 + 0.12


def add_trunk(bm, bark_faces):
    rings = []
    for z, radius in ((0.0, TRUNK_BASE), (HEIGHT * 0.92, 0.03)):
        rings.append([bm.verts.new((radius * math.cos(a), radius * math.sin(a), z))
                      for a in (2 * math.pi * i / TRUNK_SIDES for i in range(TRUNK_SIDES))])
    for i in range(TRUNK_SIDES):
        j = (i + 1) % TRUNK_SIDES
        bark_faces.add(bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i])))


def add_whorl(bm, detail, height, twist, rng, snowy, underside):
    radius = whorl_radius(height)
    crown = bm.verts.new((0.0, 0.0, height + THICKNESS * (0.6 + radius / CROWN)))
    core = bm.verts.new((0.0, 0.0, height - THICKNESS * 0.4))
    rim = []
    branches = detail.branches
    for i in range(branches * 2):
        tip = i % 2 == 0
        angle = twist + math.pi * i / branches + rng.uniform(-0.12, 0.12)
        reach = radius * (rng.uniform(0.92, 1.08) if tip else rng.uniform(0.55, 0.68))
        drop = DROOP * reach / CROWN * (1.0 if tip else 0.55) + rng.uniform(0.0, 0.08)
        rim.append(bm.verts.new((reach * math.cos(angle), reach * math.sin(angle), height - drop)))
    for i, vert in enumerate(rim):
        after = rim[(i + 1) % len(rim)]
        snowy.add(bm.faces.new((crown, vert, after)))
        underside.add(bm.faces.new((core, after, vert)))


def snow_colour(rng):
    snowy_rim = {}

    def colour(_face, loop):
        vert = loop.vert
        if abs(vert.co.x) < 1e-6 and abs(vert.co.y) < 1e-6:
            return NEEDLES
        if vert not in snowy_rim:
            snowy_rim[vert] = rng.random() < SNOW_LINE
        reach = vert.co.xy.length / max(whorl_radius(vert.co.z), 0.2)
        if snowy_rim[vert] and reach < 0.8:
            return SNOW
        return NEEDLES

    return colour


def build_spruce(detail):
    rng = random.Random(SEED)
    bm = bmesh.new()
    bark, snowy, underside = set(), set(), set()
    add_trunk(bm, bark)
    for w in range(detail.whorls):
        height = FIRST_WHORL + (HEIGHT - 0.7 - FIRST_WHORL) * w / (detail.whorls - 1)
        add_whorl(bm, detail, height, w * 0.61, rng, snowy, underside)
    tip = bm.verts.new((0.0, 0.0, HEIGHT))
    top_ring = [bm.verts.new((0.18 * math.cos(a), 0.18 * math.sin(a), HEIGHT - 0.7))
                for a in (2 * math.pi * i / 5 for i in range(5))]
    for i in range(5):
        snowy.add(bm.faces.new((tip, top_ring[i], top_ring[(i + 1) % 5])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    snow = snow_colour(rng)

    def colour(face, loop):
        if face in bark:
            return BARK
        if face in underside:
            return NEEDLES_DEEP
        return snow(face, loop)

    paint_faces(bm, colour)
    return finish(bm, detail.name, [vertex_colour_material(detail.name)])
