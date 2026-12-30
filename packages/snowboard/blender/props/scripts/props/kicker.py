import math

import bmesh

from props.paint import finish, linear, paint_faces, vertex_colour_material

STEPS = 16
COLUMNS = 6
SHOULDER = ((0.0, 0.0), (0.02, 0.6), (0.035, 0.88), (0.05, 1.0))
SCULPT = 0.012
LIP_STEPS = 2
SNOW = linear('eef3fa')
LIP = linear('ffffff')
SHOULDER_SNOW = linear('dce5f1')
SIDE = linear('a9b8cf')
BACK = linear('b4c2d8')


def cross_section(step):
    t = step / STEPS
    height = t * t
    wobble = SCULPT * math.sin(step * 1.7) * height
    side = [(-0.5 + inset * height + wobble * rise, rise * height) for inset, rise in SHOULDER]
    edge = -side[-1][0]
    top = [(-edge + 2 * edge * c / COLUMNS, height) for c in range(1, COLUMNS)]
    left = side
    right = [(-x, z) for x, z in reversed(side)]
    return [(x, -t, z) for x, z in left + top + right]


def section_height(vert):
    return vert.co.y * vert.co.y


def add_face(bm, verts, faces):
    unique = [v for i, v in enumerate(verts) if v is not verts[i - 1]]
    if len(unique) >= 3:
        faces.add(bm.faces.new(unique))


def section_verts(bm, points, cache):
    verts = []
    for point in points:
        key = tuple(round(c, 6) for c in point)
        if key not in cache:
            cache[key] = bm.verts.new(point)
        verts.append(cache[key])
    return verts


def build_kicker():
    bm = bmesh.new()
    cache = {}
    sections = [section_verts(bm, cross_section(s), cache) for s in range(STEPS + 1)]
    sides, shoulders, tops, lip, back = set(), set(), set(), set(), set()
    width = len(sections[0])
    shoulder_band = len(SHOULDER) - 1
    for s in range(STEPS):
        a, b = sections[s], sections[s + 1]
        for i in range(width - 1):
            if i < shoulder_band - 1 or i >= width - shoulder_band:
                group = sides
            elif i < shoulder_band or i >= width - shoulder_band - 1:
                group = shoulders
            else:
                group = lip if s >= STEPS - LIP_STEPS else tops
            add_face(bm, (a[i], a[i + 1], b[i + 1], b[i]), group)
    add_face(bm, list(reversed(sections[STEPS])), back)
    back = set(bmesh.ops.triangulate(bm, faces=list(back))['faces'])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    colours = ((lip, LIP), (tops, SNOW), (shoulders, SHOULDER_SNOW), (back, BACK))

    def colour(face, loop):
        for group, value in colours:
            if face in group:
                return value
        rise = min(loop.vert.co.z / max(section_height(loop.vert), 1e-6), 1.0)
        return tuple(s + (h - s) * rise for s, h in zip(SIDE, SHOULDER_SNOW))

    paint_faces(bm, colour)
    return finish(bm, 'kicker', [vertex_colour_material('kicker')])
