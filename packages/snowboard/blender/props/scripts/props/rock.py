import json
import pathlib

import bmesh
from mathutils import Vector, noise

from props.paint import finish, linear, paint_faces, vertex_colour_material

SHAPE = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'rock.json').read_text())
SEED = 5
SUBDIVISIONS = 2
LUMPS = 0.14
LUMP_SCALE = 1.3
SQUASH = 0.85
SNOW_FROM = 0.45
SNOW = linear('eef3fa')
SNOW_SHADE = linear('c8d4e8')
STONE = linear('5d6470')
STONE_DARK = linear('3e434c')


def boulder_point(direction):
    lump = noise.noise(direction * LUMP_SCALE + Vector((SEED, 0.0, 0.0)))
    point = direction * (1 + LUMPS * lump)
    point.z *= SQUASH
    return point


def build_rock():
    radius = SHAPE['radius']
    centre = Vector((0.0, 0.0, radius * (1 - 2 * SHAPE['sunk'])))
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=SUBDIVISIONS, radius=1.0)
    for vert in bm.verts:
        vert.co = centre + boulder_point(vert.co.normalized()) * radius
    bm.normal_update()

    def colour(face, loop):
        up = face.normal.z
        if up > SNOW_FROM:
            return tuple(s + (t - s) * up for s, t in zip(SNOW_SHADE, SNOW))
        shade = (loop.vert.co.z - centre.z) / radius
        return tuple(d + (s - d) * min(max(shade + 0.5, 0.0), 1.0) for d, s in zip(STONE_DARK, STONE))

    paint_faces(bm, colour)
    return finish(bm, 'rock', [vertex_colour_material('rock', roughness=0.6)])
