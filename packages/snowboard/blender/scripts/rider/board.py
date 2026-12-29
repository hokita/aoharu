import math

import bmesh
import numpy as np

from .geom import mesh_object
from .materials import textured
from .paint import canvas, ellipse, grid, srgb, to_image

LENGTH = 1.48
WAIST = 0.245
TIP_WIDTH = 0.29
THICKNESS = 0.012
KICK = 0.05
KICK_LENGTH = 0.16
INSERTS_X = (-0.27, 0.27)


def half_width(x):
    t = abs(x) / (LENGTH / 2)
    width = WAIST / 2 + (TIP_WIDTH - WAIST) / 2 * t ** 2
    if t > 0.93:
        width *= math.sqrt(max(1 - ((t - 0.93) / 0.07) ** 2, 0.0)) * 0.55 + 0.45
    return width


def lift(x):
    into_kick = abs(x) - (LENGTH / 2 - KICK_LENGTH)
    return KICK * (into_kick / KICK_LENGTH) ** 2 if into_kick > 0 else 0.0


def ridge(u, seed, scale):
    rng = np.random.default_rng(seed)
    phases = rng.uniform(0, 2 * np.pi, 5)
    total = np.zeros_like(u)
    for octave, phase in enumerate(phases):
        frequency = 3 * 2 ** octave
        total += np.abs(np.sin(u * frequency * np.pi + phase)) / 2 ** octave
    return total * scale


def mountain_bands(width, height, palette, slope, seed, streak_band):
    pixels = canvas(width, height, srgb(palette[0]))
    u, v = grid(pixels)
    diagonal = v + (u - 0.5) * slope
    for band, colour in enumerate(palette[1:], start=1):
        line = 1.25 - band / len(palette) * 1.5 + ridge(u[0], seed + band, 0.09)[None, :]
        below = diagonal < line
        pixels[below] = srgb(colour)
        if band == streak_band:
            edge = np.abs(diagonal - line) < 0.012 + 0.01 * np.sin(u * 40) ** 2
            pixels[edge & (u > 0.25) & (u < 0.8)] = srgb('#d4692a')
    return pixels


def board_image():
    top = mountain_bands(1024, 256, ['#eef3f7', '#cfe0ec', '#8fb4cf', '#5e8db3', '#3c6a93',
                                     '#a9c6dc', '#2f5b84'], slope=0.9, seed=7, streak_band=4)
    for x in INSERTS_X:
        for dx in (-0.02, 0.0, 0.02):
            for dv in (-0.05, 0.05):
                ellipse(top, (0.5 + x / LENGTH + dx, 0.5 + dv), (0.004, 0.016),
                        srgb('#20242c'))
    base = mountain_bands(1024, 256, ['#1f4b73', '#2b5f8c', '#c7dbe9', '#3d6f99', '#244f78'],
                          slope=0.6, seed=11, streak_band=3)
    return to_image('board', np.concatenate([base, top], axis=0))


def surface(bm, uv_layer, faces_of, rows, columns, z_offset, v_band, flip):
    verts = []
    for i in range(rows + 1):
        x = -LENGTH / 2 + LENGTH * i / rows
        row = []
        for j in range(columns + 1):
            y = -half_width(x) + 2 * half_width(x) * j / columns
            row.append(bm.verts.new((x, y, lift(x) + z_offset)))
        verts.append(row)
    for i in range(rows):
        for j in range(columns):
            quad = (verts[i][j], verts[i + 1][j], verts[i + 1][j + 1], verts[i][j + 1])
            face = bm.faces.new(tuple(reversed(quad)) if flip else quad)
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = ((co.x / LENGTH) + 0.5,
                                     v_band + 0.5 * (0.5 - co.y / (2 * half_width(co.x))) * 0.98)
            faces_of.append(face)
    return verts


def build():
    image = board_image()
    material = textured('board', image, roughness=0.5)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    faces = []
    rows, columns = 32, 6
    bottom = surface(bm, uv_layer, faces, rows, columns, 0.0, 0.0, flip=True)
    top = surface(bm, uv_layer, faces, rows, columns, THICKNESS, 0.5, flip=False)
    rim = [bottom[i][0] for i in range(rows + 1)] + bottom[rows][1:] + \
        [bottom[i][columns] for i in range(rows - 1, -1, -1)] + \
        [bottom[0][j] for j in range(columns - 1, 0, -1)]
    rim_top = [top[i][0] for i in range(rows + 1)] + top[rows][1:] + \
        [top[i][columns] for i in range(rows - 1, -1, -1)] + \
        [top[0][j] for j in range(columns - 1, 0, -1)]
    for k in range(len(rim)):
        n = (k + 1) % len(rim)
        bm.faces.new((rim[k], rim[n], rim_top[n], rim_top[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = mesh_object('board', bm)
    obj.data.materials.append(material)
    for poly in obj.data.polygons:
        poly.use_smooth = False
    return obj
