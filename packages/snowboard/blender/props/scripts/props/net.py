import math

import bmesh
import bpy

from props.paint import finish, linear, paint_faces, vertex_colour_material

LENGTH = 4.0
BOTTOM = 0.1
TOP = 1.2
POST_HEIGHT = 1.3
POST_RADIUS = 0.035
POST_SIDES = 6
SAG = 0.14
COLUMNS = 8
MESH = 0.2
CELLS_PER_TILE = 8
TILE = 128
STRAND_WIDTH = 6
NETTING_SLOT = 1
STRAND = (0xe5 / 255, 0x60 / 255, 0x0c / 255)
WEBBING = (0xc2 / 255, 0x4f / 255, 0x0a / 255)
V_TOP = (TOP - BOTTOM) / (MESH * CELLS_PER_TILE)
WEBBING_HEIGHT = 0.035
POST_COLOUR = linear('e8701a')
NEUTRAL = (1.0, 1.0, 1.0, 1.0)


def is_strand(x, y):
    cell = TILE // CELLS_PER_TILE
    return (x + y) % cell < STRAND_WIDTH or (x - y) % cell < STRAND_WIDTH


def is_webbing(y):
    v = (y + 0.5) / TILE
    return v < WEBBING_HEIGHT or V_TOP - WEBBING_HEIGHT < v <= V_TOP


def netting_image():
    image = bpy.data.images.new('netting', TILE, TILE, alpha=True)
    pixels = []
    for y in range(TILE):
        for x in range(TILE):
            if is_webbing(y):
                pixels.extend((*WEBBING, 1.0))
            else:
                pixels.extend((*STRAND, 1.0 if is_strand(x, y) else 0.0))
    image.pixels.foreach_set(pixels)
    image.pack()
    return image


def netting_material():
    material = bpy.data.materials.new('netting')
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    shader = nodes['Principled BSDF']
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = netting_image()
    links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    links.new(texture.outputs['Alpha'], shader.inputs['Alpha'])
    material.surface_render_method = 'BLENDED'
    return material


def add_post(bm, y):
    ring = [(POST_RADIUS * math.cos(a), y + POST_RADIUS * math.sin(a))
            for a in (2 * math.pi * i / POST_SIDES for i in range(POST_SIDES))]
    low = [bm.verts.new((x, v, 0.0)) for x, v in ring]
    high = [bm.verts.new((x, v, POST_HEIGHT)) for x, v in ring]
    for i in range(POST_SIDES):
        j = (i + 1) % POST_SIDES
        bm.faces.new((low[i], low[j], high[j], high[i])).material_index = 0
    bm.faces.new(high).material_index = 0


def add_netting(bm):
    uv = bm.loops.layers.uv.new('UVMap')
    span = MESH * CELLS_PER_TILE
    bottom, top = [], []
    for c in range(COLUMNS + 1):
        u = c / COLUMNS
        y = LENGTH / 2 - u * LENGTH
        sag = SAG * 4 * (u * 2 % 1) * (1 - u * 2 % 1) if 0 < u < 1 else 0.0
        bottom.append((bm.verts.new((0.0, y, BOTTOM)), u * LENGTH / span, 0.0))
        top.append((bm.verts.new((0.0, y, TOP - sag)), u * LENGTH / span, V_TOP))
    for c in range(COLUMNS):
        quad = (bottom[c], bottom[c + 1], top[c + 1], top[c])
        face = bm.faces.new([vert for vert, _, _ in quad])
        face.material_index = NETTING_SLOT
        for loop, (_, u, v) in zip(face.loops, quad):
            loop[uv].uv = (u, v)


def build_net():
    bm = bmesh.new()
    add_post(bm, LENGTH / 2 - POST_RADIUS)
    add_post(bm, 0.0)
    add_netting(bm)
    paint_faces(bm, lambda face, _loop: NEUTRAL if face.material_index == NETTING_SLOT else POST_COLOUR)
    return finish(bm, 'net', [vertex_colour_material('net_post', roughness=0.6), netting_material()])
