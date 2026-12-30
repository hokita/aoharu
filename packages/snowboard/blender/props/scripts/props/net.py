import bmesh
import bpy

from props.paint import finish, solid_material

LENGTH = 4.0
BOTTOM = 0.1
TOP = 1.2
POST_HEIGHT = 1.3
POST_HALF = 0.03
SAG = 0.06
COLUMNS = 8
MESH = 0.2
CELLS_PER_TILE = 8
TILE = 64
STRAND = (0xf0 / 255, 0x7a / 255, 0x1e / 255, 1.0)


def netting_image():
    image = bpy.data.images.new('netting', TILE, TILE, alpha=True)
    cell = TILE // CELLS_PER_TILE
    pixels = []
    for y in range(TILE):
        for x in range(TILE):
            strand = x % cell < 2 or y % cell < 2
            pixels.extend(STRAND if strand else (0.0, 0.0, 0.0, 0.0))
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
    texture.interpolation = 'Closest'
    clip = nodes.new('ShaderNodeMath')
    clip.operation = 'ROUND'
    links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    links.new(texture.outputs['Alpha'], clip.inputs[0])
    links.new(clip.outputs['Value'], shader.inputs['Alpha'])
    material.surface_render_method = 'DITHERED'
    return material


def add_post(bm, y):
    corners = [(-POST_HALF, y - POST_HALF), (POST_HALF, y - POST_HALF),
               (POST_HALF, y + POST_HALF), (-POST_HALF, y + POST_HALF)]
    low = [bm.verts.new((x, v, 0.0)) for x, v in corners]
    high = [bm.verts.new((x, v, POST_HEIGHT)) for x, v in corners]
    faces = [bm.faces.new((low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i])) for i in range(4)]
    faces.append(bm.faces.new(high))
    for face in faces:
        face.material_index = 0


def add_netting(bm):
    uv = bm.loops.layers.uv.new('UVMap')
    span = MESH * CELLS_PER_TILE
    bottom, top = [], []
    for c in range(COLUMNS + 1):
        u = c / COLUMNS
        y = LENGTH / 2 - u * LENGTH
        sag = SAG * 4 * (u * 2 % 1) * (1 - u * 2 % 1) if 0 < u < 1 else 0.0
        bottom.append((bm.verts.new((0.0, y, BOTTOM)), u * LENGTH / span))
        top.append((bm.verts.new((0.0, y, TOP - sag)), u * LENGTH / span))
    for c in range(COLUMNS):
        quad = (bottom[c], bottom[c + 1], top[c + 1], top[c])
        face = bm.faces.new([v for v, _ in quad])
        face.material_index = 1
        for loop, (vert, u) in zip(face.loops, quad):
            loop[uv].uv = (u, (vert.co.z - BOTTOM) / span)


def build_net():
    bm = bmesh.new()
    add_post(bm, LENGTH / 2 - POST_HALF)
    add_post(bm, 0.0)
    add_netting(bm)
    return finish(bm, 'net', [solid_material('net_post', '3d3a36'), netting_material()])
