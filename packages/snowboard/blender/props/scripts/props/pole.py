import bmesh

from props.mound import add_snow_mound
from props.paint import finish, linear, paint_faces, vertex_colour_material

HEIGHT = 1.5
CORE = 0.025
PAD_HALF = (0.09, 0.06)
PAD_CORNER = 0.025
PAD_RINGS = (0.2, 0.24, 1.32, 1.36)
CAP_TOP_SCALE = 0.7
ORANGE = linear('f07a1e')
CAP = linear('2a2a2a')
SNOW = linear('eef3fa')
MOUND = (0.18, 0.12, 6)


def pad_outline(scale):
    hx, hy = PAD_HALF[0] * scale, PAD_HALF[1] * scale
    c = PAD_CORNER * scale
    return [(hx, hy - c), (hx - c, hy), (c - hx, hy), (-hx, hy - c),
            (-hx, c - hy), (c - hx, -hy), (hx - c, -hy), (hx, c - hy)]


def ring(bm, outline, z):
    return [bm.verts.new((x, y, z)) for x, y in outline]


def bridge(bm, low, high, faces):
    n = len(low)
    for i in range(n):
        j = (i + 1) % n
        faces.add(bm.faces.new((low[i], low[j], high[j], high[i])))


def build_pole():
    bm = bmesh.new()
    orange, cap = set(), set()
    core = [(CORE * x / PAD_HALF[0], CORE * y / PAD_HALF[0]) for x, y in pad_outline(1)[::2]]
    bridge(bm, ring(bm, core, 0.0), ring(bm, core, PAD_RINGS[0]), cap)
    scales = (0.85, 1.0, 1.0, 0.85)
    rings = [ring(bm, pad_outline(s), z) for s, z in zip(scales, PAD_RINGS)]
    orange.add(bm.faces.new(list(reversed(rings[0]))))
    for low, high in zip(rings, rings[1:]):
        bridge(bm, low, high, orange)
    top = ring(bm, pad_outline(CAP_TOP_SCALE), HEIGHT)
    bridge(bm, rings[-1], top, cap)
    cap.add(bm.faces.new(top))
    mound = add_snow_mound(bm, (0.0, 0.0), *MOUND)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    paint_faces(bm, lambda face, _loop: SNOW if face in mound else CAP if face in cap else ORANGE)
    return finish(bm, 'pole', [vertex_colour_material('pole', roughness=0.6)])
