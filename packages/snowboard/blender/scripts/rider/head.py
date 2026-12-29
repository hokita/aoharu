import math

import bmesh
from mathutils import Vector

from . import anatomy as A
from .face import face_uv
from .geom import assign, box, ellipsoid, loft, mesh_object, solid, thicken


def anime_skull(co):
    x, y, z = co.x, co.y, co.z
    if z < 0:
        t = min(-z, 1.0)
        x *= 1.0 - 0.42 * t ** 1.6
        y = y * (1.0 - 0.3 * t ** 1.4) - 0.12 * t ** 2
    if y < 0:
        y *= 0.9
    return Vector((x * A.HEAD_HALF_WIDTH, y * A.HEAD_HALF_DEPTH + 0.006,
                   z * 0.118 + A.HEAD_CENTRE))


def head():
    obj = ellipsoid('head', (0, 0, 0), (1, 1, 1), 40, 28)
    for v in obj.data.vertices:
        v.co = anime_skull(v.co.copy())
    uv = obj.data.uv_layers.new(name='UVMap')
    for loop in obj.data.loops:
        co = obj.data.vertices[loop.vertex_index].co
        u, v = face_uv(co.x, co.z)
        uv.data[loop.index].uv = (min(max(u, 0.0), 1.0), min(max(v, 0.0), 1.0))
    neck = loft('neck', [((0, 0.012, 1.31), 0.036, 0.036), ((0, 0.012, 1.42), 0.034, 0.036)],
                segments=12)
    return [solid(obj, 'face'), solid(neck, 'skin')]


def head_radius(direction, z):
    t = (z - A.HEAD_CENTRE) / 0.118
    taper = 1.0 - 0.42 * max(-t, 0.0) ** 1.6
    span = math.sqrt(max(1.0 - min(t * t, 1.0), 0.0))
    rx = A.HEAD_HALF_WIDTH * span * taper
    ry = A.HEAD_HALF_DEPTH * span * (0.9 if direction.y < 0 else 1.0)
    return 1.0 / math.sqrt((direction.x / rx) ** 2 + (direction.y / ry) ** 2)


HAIR_CLUMPS = [
    (-32, 1.535, 0.030), (-14, 1.525, 0.032), (6, 1.53, 0.030), (24, 1.54, 0.030),
    (-52, 1.43, 0.026), (52, 1.43, 0.026), (-70, 1.405, 0.034), (70, 1.405, 0.034),
    (-92, 1.40, 0.036), (92, 1.40, 0.036), (-115, 1.395, 0.036), (115, 1.395, 0.036),
    (-140, 1.39, 0.04), (140, 1.39, 0.04), (-162, 1.385, 0.04), (162, 1.385, 0.04),
    (180, 1.39, 0.04),
]


def clump(angle_degrees, tip_z, width):
    angle = math.radians(angle_degrees)
    direction = Vector((math.sin(angle), -math.cos(angle), 0.0))
    is_bang = abs(angle_degrees) < 40
    top = 1.60 if is_bang else helmet_rim(direction.y * A.HEAD_HALF_DEPTH) - 0.01
    heights = [top + (tip_z - top) * f for f in (0.0, 0.35, 0.65, 0.88, 1.0)]
    stations = []
    for i, z in enumerate(heights):
        surface = head_radius(direction, max(z, A.CHIN + 0.03))
        flare = 0.006 + 0.012 * (i / 4) ** 2
        lift = 0.0 if is_bang else 0.004 * i
        point = direction * (surface + flare + lift)
        point.z = z
        point.y += 0.006
        thin = [1.0, 1.0, 0.9, 0.6, 0.12][i]
        stations.append((point, width * thin, 0.012 * thin))
    obj = loft(f'hair_{angle_degrees}', stations, segments=6,
               reference=Vector((direction.y, -direction.x, 0.0)), caps=(True, True))
    assign(obj, lambda c, n: 'hair_tip' if c.z < tip_z + 0.035 and not is_bang else 'hair')
    return obj


def hair():
    cap = shell_part('hair_cap', (0.084, 0.098, 0.112), (0, 0.01, 1.515),
                     lambda c: c.y > 0.01 or c.z > 1.555, segments=28, rings=18)
    return [solid(cap, 'hair'), *[clump(*c) for c in HAIR_CLUMPS]]


def shell_part(name, radii, centre, keep, segments=24, rings=14, rim=None):
    obj = ellipsoid(name, centre, radii, segments, rings)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    doomed = [f for f in bm.faces if not keep(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=doomed, context='FACES')
    if rim:
        for v in [v for v in bm.verts if v.is_boundary]:
            v.co.z = rim(v.co.y)
    thicken(bm, 0.008)
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def helmet_rim(y):
    return 1.525 - 0.28 * y


def helmet():
    shell = shell_part('helmet', (0.1, 0.112, 0.108), (0, 0.012, 1.535),
                       lambda c: c.z > helmet_rim(c.y), segments=36, rings=22,
                       rim=helmet_rim)
    vents = [box(f'vent_{i}', (x, 0.03, 1.643), (0.006, 0.03, 0.004)) for i, x in
             enumerate((-0.03, 0.0, 0.03))]
    return [solid(shell, 'cream'), *[solid(v, 'black') for v in vents]]


def curved_band(name, centre, radii, z_range, angle_range, segments=16):
    bm = bmesh.new()
    rows = []
    for z in z_range:
        row = []
        for k in range(segments + 1):
            a = angle_range[0] + (angle_range[1] - angle_range[0]) * k / segments
            row.append(bm.verts.new((centre[0] + radii[0] * math.sin(a),
                                     centre[1] - radii[1] * math.cos(a), z)))
        rows.append(row)
    for r0, r1 in zip(rows, rows[1:]):
        for k in range(segments):
            bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
    thicken(bm, 0.01)
    return mesh_object(name, bm)


def goggles():
    strap = curved_band('goggle_strap', (0, 0.012, 0), (0.106, 0.118), (1.575, 1.598),
                        (-math.pi, math.pi), segments=32)
    frame = curved_band('goggle_frame', (0, 0.006, 0), (0.108, 0.118), (1.548, 1.624),
                        (-1.0, 1.0))
    lens = curved_band('goggle_lens', (0, 0.0, 0), (0.112, 0.124), (1.555, 1.617), (-0.92, 0.92))
    return [solid(strap, 'black'), solid(frame, 'black'), solid(lens, 'lens')]


def enlarge(obj):
    pivot = Vector((0.0, 0.0, A.CHIN))
    for v in obj.data.vertices:
        v.co = pivot + (v.co - pivot) * A.HEAD_SCALE
    return obj


def build():
    parts = [*head(), *hair(), *helmet(), *goggles()]
    return [p if p.name == 'neck' else enlarge(p) for p in parts]
