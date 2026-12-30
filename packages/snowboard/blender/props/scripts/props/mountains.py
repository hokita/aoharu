import json
import math
import pathlib

import bmesh
from mathutils import Vector, noise

from props.paint import finish, linear, paint_faces, vertex_colour_material

NEAR = {
    'name': 'range_near', 'inner': 118, 'outer': 158, 'peak': 22, 'seed': 3,
    'scale': 38, 'haze': 0.0, 'columns': 128, 'rows': 9,
}
FAR = {
    'name': 'range_far', 'inner': 160, 'outer': 192, 'peak': 36, 'seed': 11,
    'scale': 55, 'haze': 0.2, 'columns': 128, 'rows': 9,
}
SKY = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'sky.json').read_text())
SUN_ELEVATION = math.radians(SKY['sunElevationDegrees'])
SUN_AZIMUTH = math.radians(SKY['sunAzimuthDegrees'])
SUN = Vector((
    math.sin(SUN_AZIMUTH) * math.cos(SUN_ELEVATION),
    -math.cos(SUN_AZIMUTH) * math.cos(SUN_ELEVATION),
    math.sin(SUN_ELEVATION),
))
SHADE = linear('8fa3cc')
SUN_WRAP = 0.25
INNER_DROP = math.radians(7)
OUTER_DROP = math.radians(3)
ENVELOPE_POWER = 0.7
FLOOR = 0.3
SNOW_LINE = 0.42
SNOW_JITTER = 0.12
GENTLE = 0.62
STEEP = 0.42
SNOW = linear('f4f7fc')
SNOW_SHADE = linear('c9d4e6')
ROCK = linear('4d5d74')
HAZE = linear(SKY['horizon'].lstrip('#'))
GLOW = linear(SKY['glow'].lstrip('#'))
SUNLIGHT = linear(SKY['sunlight'].lstrip('#'))
VALLEY_HEIGHT = 0.45


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def smooth(edge0, edge1, value):
    t = min(max((value - edge0) / (edge1 - edge0), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def sunlight(normal):
    return min(max((Vector(normal).dot(SUN) + SUN_WRAP) / (1 + SUN_WRAP), 0.0), 1.0)


def face_light(normal):
    return lerp(SHADE, SUNLIGHT, sunlight(normal))


def sun_glow(to_sun):
    return sum(term['weight'] * to_sun ** term['power'] for term in SKY['glowTerms'])


def sky_haze(position):
    glow = sun_glow(max(0.0, Vector(position).normalized().dot(SUN)))
    return tuple(h + g * glow for h, g in zip(HAZE[:3], GLOW[:3])) + (1.0,)


def ridge_noise(spec, x, y):
    point = (x / spec['scale'], y / spec['scale'], spec['seed'] * 7.31)
    return noise.ridged_multi_fractal(point, 1.0, 2.0, 5, 1.0, 2.0, noise_basis='PERLIN_ORIGINAL')


def grid_points(spec):
    noise.seed_set(spec['seed'])
    rows = []
    for row in range(spec['rows'] + 1):
        across = row / spec['rows']
        radius = spec['inner'] + (spec['outer'] - spec['inner']) * across
        base = -radius * math.tan(INNER_DROP + (OUTER_DROP - INNER_DROP) * across)
        envelope = math.sin(math.pi * across) ** ENVELOPE_POWER
        cells = []
        for column in range(spec['columns']):
            angle = 2 * math.pi * column / spec['columns']
            x, y = radius * math.cos(angle), radius * math.sin(angle)
            cells.append((x, y, base, envelope, ridge_noise(spec, x, y)))
        rows.append(cells)
    values = [cell[4] for cells in rows for cell in cells]
    low, high = min(values), max(values)
    return [
        [(x, y, base + envelope * spec['peak'] * (FLOOR + (1 - FLOOR) * (n - low) / (high - low)))
         for x, y, base, envelope, n in cells]
        for cells in rows
    ]


def build_range(spec):
    bm = bmesh.new()
    rows = [[bm.verts.new(point) for point in cells] for cells in grid_points(spec)]
    columns = spec['columns']
    for row in range(spec['rows']):
        for column in range(columns):
            nxt = (column + 1) % columns
            bm.faces.new((rows[row][column], rows[row][nxt], rows[row + 1][nxt], rows[row + 1][column]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for face in bm.faces:
        if face.normal.z < 0:
            face.normal_flip()
    bm.normal_update()
    for face in bm.faces:
        face.smooth = True
    noise.seed_set(spec['seed'])

    def colour(face, loop):
        vert = loop.vert
        height = (vert.co.z + math.hypot(vert.co.x, vert.co.y) * math.tan(OUTER_DROP)) / spec['peak']
        jitter = (noise.noise((vert.co.x / 9, vert.co.y / 9, 1.7)) * 2 - 1) * SNOW_JITTER
        snowy = smooth(SNOW_LINE - 0.05, SNOW_LINE + 0.05, height + jitter)
        gentle = smooth(STEEP, GENTLE, vert.normal.z)
        snow = lerp(SNOW_SHADE, SNOW, gentle)
        light = face_light(vert.normal)
        ground = tuple(c * l for c, l in zip(lerp(ROCK, snow, snowy * gentle), light))
        valley = 1 - smooth(0.0, VALLEY_HEIGHT, height)
        return lerp(ground, sky_haze(vert.co), spec['haze'] + (1 - spec['haze']) * valley)

    paint_faces(bm, colour)
    return finish(bm, spec['name'], [vertex_colour_material(spec['name'])])
