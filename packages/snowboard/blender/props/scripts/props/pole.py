import math

import bmesh

from props.paint import finish, linear, paint_faces, vertex_colour_material

HEIGHT = 1.5
RADIUS = 0.04
SIDES = 8
BAND = (1.18, 1.32)
ORANGE = linear('f07a1e')
WHITE = linear('f4f6f8')
RINGS = (0.0, BAND[0], BAND[1], HEIGHT)


def build_pole():
    bm = bmesh.new()
    rings = [
        [bm.verts.new((RADIUS * math.cos(a), RADIUS * math.sin(a), z))
         for a in (2 * math.pi * i / SIDES for i in range(SIDES))]
        for z in RINGS
    ]
    banded = set()
    for r in range(len(RINGS) - 1):
        for i in range(SIDES):
            j = (i + 1) % SIDES
            face = bm.faces.new((rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]))
            if RINGS[r] == BAND[0]:
                banded.add(face)
    bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    paint_faces(bm, lambda face, _loop: WHITE if face in banded else ORANGE)
    return finish(bm, 'pole', [vertex_colour_material('pole', roughness=0.6)])
