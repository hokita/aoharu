import json
import math
import pathlib

import bmesh

from props.paint import finish, linear, paint_faces, vertex_colour_material

SHAPE = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'rails.json').read_text())
STEEL = linear('9aa3ad')
ORANGE = linear('f07a1e')
DARK = linear('2a2a2a')
BOX_LID = 0.06
BAR_SIDES = 8
POST_INSET = 0.8


def cuboid(bm, x_half, y_from, y_to, z_from, z_to):
    corners = [(x, y, z) for z in (z_from, z_to) for y in (y_from, y_to) for x in (-x_half, x_half)]
    verts = [bm.verts.new(c) for c in corners]
    quads = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return {bm.faces.new([verts[i] for i in quad]) for quad in quads}


def build_box():
    shape = SHAPE['box']
    bm = bmesh.new()
    length, top = shape['length'], shape['top']
    lid = cuboid(bm, shape['width'] / 2, 0, -length, top - BOX_LID, top)
    cuboid(bm, shape['base'] / 2, 0, -length, 0, top - BOX_LID)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    paint_faces(bm, lambda face, _loop: STEEL if face in lid else ORANGE)
    return finish(bm, 'box', [vertex_colour_material('pole', roughness=0.6)])


def bar(bm, radius, centre_z, length):
    rings = []
    for y in (0, -length):
        rings.append([
            bm.verts.new((radius * math.cos(a), y, centre_z + radius * math.sin(a)))
            for a in (2 * math.pi * k / BAR_SIDES for k in range(BAR_SIDES))
        ])
    faces = set()
    near, far = rings
    for k in range(BAR_SIDES):
        j = (k + 1) % BAR_SIDES
        faces.add(bm.faces.new((near[k], near[j], far[j], far[k])))
    faces.add(bm.faces.new(list(reversed(near))))
    faces.add(bm.faces.new(far))
    return faces


def build_rail():
    shape = SHAPE['rail']
    bm = bmesh.new()
    length, top, radius = shape['length'], shape['top'], shape['width'] / 2
    steel = bar(bm, radius, top - radius, length)
    half_post = shape['post'] / 2
    for at in (POST_INSET, length - POST_INSET):
        cuboid(bm, half_post, -at + half_post, -at - half_post, 0, top - radius)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    paint_faces(bm, lambda face, _loop: STEEL if face in steel else DARK)
    return finish(bm, 'rail', [vertex_colour_material('pole', roughness=0.6)])
