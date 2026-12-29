from mathutils import Vector

from . import anatomy as A
from .geom import assign, box, ellipsoid, loft, solid, subdivide

TORSO = [
    (0.74, 0.188, 0.150, 0.004),
    (0.80, 0.184, 0.146, 0.004),
    (0.92, 0.172, 0.136, 0.002),
    (1.06, 0.170, 0.130, 0.0),
    (1.18, 0.178, 0.128, 0.0),
    (1.27, 0.176, 0.122, 0.004),
    (1.33, 0.132, 0.108, 0.008),
    (1.36, 0.094, 0.092, 0.010),
    (1.40, 0.090, 0.090, 0.012),
]


def torso_front_y(z):
    for (z0, _, ry0, y0), (z1, _, ry1, y1) in zip(TORSO, TORSO[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return (y0 + (y1 - y0) * t) - (ry0 + (ry1 - ry0) * t)
    raise ValueError(f'z {z} outside the torso')


def jacket_panel(centre, normal):
    side = abs(normal.x) > 0.78 and centre.z < 1.25
    yoke = normal.y > 0.35 and centre.z > 1.17 and abs(centre.x) > 0.05
    lining = centre.z > 1.395
    return 'orange' if side or yoke or lining else 'jacket'


def jacket_torso():
    stations = [((0.0, y, z), rx, ry) for z, rx, ry, y in TORSO]
    obj = loft('jacket', stations, segments=20, reference=Vector((1, 0, 0)), caps=(True, True))
    subdivide(obj)
    assign(obj, jacket_panel)
    return obj


def hood():
    obj = ellipsoid('hood', (0.0, 0.115, 1.37), (0.105, 0.05, 0.068), 20, 14)
    assign(obj, lambda c, n: 'orange' if n.y < -0.25 else 'jacket')
    return obj


def front_details():
    parts = [box('zip_front', (0.0, torso_front_y(1.08) + 0.003, 1.08), (0.006, 0.004, 0.33))]
    for side in (-1, 1):
        x = 0.048 * side
        parts.append(box(f'chest_zip_{side}', (x, torso_front_y(1.19) + 0.002, 1.19),
                         (0.006, 0.004, 0.055)))
        pocket_y = torso_front_y(0.90)
        parts.append(box(f'pocket_{side}', (0.105 * side, pocket_y - 0.002, 0.875),
                         (0.085, 0.02, 0.1), bevel=0.006))
        parts.append(box(f'flap_{side}', (0.105 * side, pocket_y - 0.01, 0.935),
                         (0.092, 0.016, 0.035), bevel=0.005))
    for obj in parts:
        name = obj.name
        solid(obj, 'black' if name == 'zip_front' else 'orange' if 'zip' in name else 'jacket')
    return parts


def sleeve(side):
    path = [
        (A.mirrored((0.10, 0.0, 1.27), side), 0.068, 0.068),
        (A.mirrored(A.SHOULDER, side), 0.074, 0.072),
        (A.mirrored(A.SHOULDER.lerp(A.ELBOW, 0.5), side), 0.074, 0.072),
        (A.mirrored(A.ELBOW, side), 0.070, 0.068),
        (A.mirrored(A.ELBOW.lerp(A.WRIST, 0.6), side), 0.068, 0.066),
        (A.mirrored(A.WRIST, side), 0.064, 0.062),
    ]
    obj = loft(f'sleeve_{side}', path, segments=14, reference=Vector((0, 1, 0)))
    subdivide(obj)
    assign(obj, lambda c, n: 'orange' if n.y > 0.45 and c.z > 1.14 else 'jacket')
    cuff_path = [
        (A.mirrored(A.ELBOW.lerp(A.WRIST, 0.82), side), 0.069, 0.067),
        (A.mirrored(A.ELBOW.lerp(A.WRIST, 0.95), side), 0.069, 0.067),
    ]
    cuff = solid(loft(f'cuff_{side}', cuff_path, segments=14, reference=Vector((0, 1, 0))), 'black')
    return [obj, cuff]


def mitten(side):
    hand = A.mirrored(A.HAND, side)
    palm = ellipsoid(f'mitten_{side}', hand, (0.042, 0.036, 0.062), 14, 10)
    thumb = ellipsoid(f'thumb_{side}', hand + Vector((-0.02 * side, -0.03, 0.012)),
                      (0.018, 0.017, 0.03), 10, 8)
    return [solid(palm, 'black'), solid(thumb, 'black')]


def pants():
    pelvis = loft('pelvis', [((0.0, 0.0, 0.70), 0.17, 0.128), ((0.0, 0.0, 0.95), 0.165, 0.125)],
                  segments=18)
    parts = [solid(pelvis, 'pants')]
    for side in (-1, 1):
        stations = [
            ((0.088 * side, 0.0, 0.86), 0.112, 0.104),
            ((0.102 * side, -0.004, 0.64), 0.118, 0.11),
            ((0.108 * side, -0.012, 0.45), 0.122, 0.114),
            ((0.112 * side, -0.006, 0.31), 0.122, 0.116),
            ((0.115 * side, 0.0, 0.215), 0.108, 0.104),
            ((0.115 * side, 0.0, 0.150), 0.086, 0.086),
        ]
        leg = loft(f'leg_{side}', stations, segments=16)
        subdivide(leg)
        parts.append(solid(leg, 'pants'))
        parts.append(solid(loft(f'ankle_strap_{side}', [
            ((0.115 * side, 0.0, 0.17), 0.097, 0.095),
            ((0.115 * side, 0.0, 0.195), 0.103, 0.100),
        ], segments=16), 'black'))
        parts.append(solid(box(f'cargo_{side}', (0.222 * side, -0.005, 0.53),
                               (0.03, 0.12, 0.14), bevel=0.008), 'pants'))
        parts.append(solid(box(f'cargo_flap_{side}', (0.23 * side, -0.005, 0.595),
                               (0.034, 0.128, 0.04), bevel=0.006), 'pants'))
        parts.append(solid(box(f'thigh_zip_{side}', (0.135 * side, -0.124, 0.56),
                               (0.005, 0.004, 0.06)), 'orange'))
    return parts


def boot(side):
    x = A.FOOT_X * side
    shaft = loft(f'boot_shaft_{side}', [
        ((x, 0.008, A.SOLE + 0.03), 0.066, 0.074),
        ((x, 0.008, 0.20), 0.072, 0.076),
    ], segments=16)
    foot = loft(f'boot_foot_{side}', [
        ((x, 0.075, A.SOLE + 0.05), 0.05, 0.045),
        ((x, 0.035, A.SOLE + 0.052), 0.059, 0.05),
        ((x, -0.05, A.SOLE + 0.046), 0.059, 0.045),
        ((x, -0.12, A.SOLE + 0.038), 0.053, 0.036),
        ((x, -0.158, A.SOLE + 0.03), 0.034, 0.024),
    ], segments=14)
    sole = box(f'boot_sole_{side}', (x, -0.04, A.SOLE + 0.009), (0.122, 0.232, 0.02),
               bevel=0.008)
    strap = loft(f'boot_strap_{side}', [
        ((x, 0.008, 0.125), 0.072, 0.079), ((x, 0.008, 0.145), 0.073, 0.08),
    ], segments=16)
    toe_strap = box(f'toe_strap_{side}', (x, -0.075, A.SOLE + 0.082), (0.116, 0.03, 0.026),
                    bevel=0.006)
    subdivide(foot)
    return [solid(shaft, 'cream'), solid(foot, 'cream'), solid(sole, 'sole'),
            solid(strap, 'black'), solid(toe_strap, 'black')]


def build():
    parts = [jacket_torso(), hood(), *front_details(), *pants()]
    for side in (-1, 1):
        parts += sleeve(side) + mitten(side) + boot(side)
    return parts

