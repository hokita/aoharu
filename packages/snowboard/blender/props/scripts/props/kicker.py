import json
import pathlib

import bmesh
import bpy
import numpy as np

from props.paint import finish, linear, paint_faces, textured_material

SHAPE = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'kicker.json').read_text())
STEPS = SHAPE['runSteps']
COLUMNS = 6
BANK_STEPS = SHAPE['bankSteps']
LIP_STEPS = 2
SNOW = linear('eef3fa')
LIP = linear('ffffff')
BANK_TOP = linear('dce5f1')
BANK_FOOT = linear('eef3fa')
BACK = linear('b4c2d8')
SNOW_WIDTH = 512
SNOW_HEIGHT = 128
TOP_PIXELS = 256
WALL_PIXELS = 128
RIDGES = 36
RIDGE_DEPTH = 0.08
RUTS = (0.22, 0.78)
RUT_DEPTH = 0.2
RUT_WIDTH = 0.025
WALL_LAYERS = 6
WALL_DEPTH = 0.06
GRAIN = 0.04
SNOW_SEED = 5
TILES_ALONG = 3.6
TOP_U = 0.5
WALL_U = (0.5, 0.75)
BANK_U = (0.75, 1.0)


def ramp_height(along):
    t = min(max(along / SHAPE['length'], 0.0), 1.0)
    return SHAPE['height'] * t * t


def bank_run(along):
    return SHAPE['bankMin'] + SHAPE['bankPerHeight'] * ramp_height(along)


def bank_fall(outward):
    s = min(max(outward, 0.0), 1.0)
    return 1 - s * s * (3 - 2 * s)


def surface(across, along):
    if along < 0 or along >= SHAPE['length']:
        return 0.0
    outside = abs(across) - SHAPE['width'] / 2
    return ramp_height(along) * bank_fall(outside / bank_run(along))


def half_footprint():
    return SHAPE['width'] / 2 + bank_run(SHAPE['length'])


def top_profile(across):
    ridge = 1 - RIDGE_DEPTH * (0.5 + 0.5 * np.cos(2 * np.pi * RIDGES * across))
    ruts = sum(np.exp(-((across - rut) / RUT_WIDTH) ** 2) for rut in RUTS)
    return ridge - RUT_DEPTH * ruts


def wall_profile(up):
    return 1 - WALL_DEPTH * (0.5 + 0.5 * np.cos(2 * np.pi * WALL_LAYERS * up))


def snow_pixels():
    rng = np.random.default_rng(SNOW_SEED)
    top = top_profile(np.arange(TOP_PIXELS) / TOP_PIXELS)
    wall = wall_profile(np.arange(WALL_PIXELS) / WALL_PIXELS)
    bank = np.ones(SNOW_WIDTH - TOP_PIXELS - WALL_PIXELS)
    profile = np.concatenate([top, wall, bank])
    value = profile[None, :] - GRAIN * rng.random((SNOW_HEIGHT, SNOW_WIDTH))
    pixels = np.ones((SNOW_HEIGHT, SNOW_WIDTH, 4))
    pixels[..., :3] = value[..., None]
    return pixels


def snow_image():
    image = bpy.data.images.new('kicker_snow', SNOW_WIDTH, SNOW_HEIGHT, alpha=False)
    image.pixels.foreach_set(snow_pixels().astype(np.float32).ravel())
    image.pack()
    return image


def unit(across_m, height_m, along_m):
    return (across_m / SHAPE['width'], -along_m / SHAPE['length'], height_m / SHAPE['height'])


def cross_section(step):
    along = SHAPE['length'] * step / STEPS
    top = ramp_height(along)
    run = bank_run(along)
    half = SHAPE['width'] / 2
    right = [(half + run * (1 - k / BANK_STEPS), top * bank_fall(1 - k / BANK_STEPS), 1 - k / BANK_STEPS) for k in range(BANK_STEPS + 1)]
    middle = [(half - 2 * half * c / COLUMNS, top, None) for c in range(1, COLUMNS)]
    left = [(-x, h, s) for x, h, s in reversed(right)]
    return [(unit(x, h, along), s) for x, h, s in right + middle + left]


def section_verts(bm, points, cache):
    verts = []
    for point, _ in points:
        key = tuple(round(c, 6) for c in point)
        if key not in cache:
            cache[key] = bm.verts.new(point)
        verts.append(cache[key])
    return verts


def add_face(bm, verts, faces):
    unique = [v for i, v in enumerate(verts) if v is not verts[i - 1]]
    if len(unique) >= 3:
        faces.add(bm.faces.new(unique))


def surface_uv(face, vert, bank_of, banks, walls):
    x, y, z = vert.co
    if face in walls:
        return (WALL_U[0] + (WALL_U[1] - WALL_U[0]) * z, x * TILES_ALONG)
    if face in banks:
        return (BANK_U[0] + (BANK_U[1] - BANK_U[0]) * bank_of.get(vert, 0.0), -y * TILES_ALONG)
    return (TOP_U * (x + 0.5), -y * TILES_ALONG)


def unwrap(bm, bank_of, banks, walls):
    uv = bm.loops.layers.uv.new('UVMap')
    for face in bm.faces:
        for loop in face.loops:
            loop[uv].uv = surface_uv(face, loop.vert, bank_of, banks, walls)


def build_kicker():
    bm = bmesh.new()
    cache = {}
    points = [cross_section(s) for s in range(STEPS + 1)]
    sections = [section_verts(bm, p, cache) for p in points]
    bank_of = {}
    for section, pts in zip(sections, points):
        for vert, (_, outward) in zip(section, pts):
            if outward is not None and outward > 0:
                bank_of[vert] = outward
    banks, tops, lip, back = set(), set(), set(), set()
    width = len(sections[0])
    for s in range(STEPS):
        a, b = sections[s], sections[s + 1]
        for i in range(width - 1):
            quad = (a[i], b[i], b[i + 1], a[i + 1])
            if i < BANK_STEPS or i >= width - 1 - BANK_STEPS:
                group = banks
            else:
                group = lip if s >= STEPS - LIP_STEPS else tops
            add_face(bm, quad, group)
    lip_row = sections[STEPS]
    feet = [bm.verts.new((v.co.x, v.co.y, 0.0)) if v.co.z > 1e-6 else v for v in lip_row]
    for i in range(width - 1):
        add_face(bm, (lip_row[i], lip_row[i + 1], feet[i + 1], feet[i]), back)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for face in bm.faces:
        face.smooth = face not in back
    colours = ((lip, LIP), (tops, SNOW), (back, BACK))

    def colour(face, loop):
        for group, value in colours:
            if face in group:
                return value
        outward = bank_of.get(loop.vert, 0.0)
        return tuple(t + (f - t) * outward for t, f in zip(BANK_TOP, BANK_FOOT))

    paint_faces(bm, colour)
    unwrap(bm, bank_of, banks, back)
    return finish(bm, 'kicker', [textured_material('kicker', snow_image())])
