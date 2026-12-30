import bpy
import numpy as np

from props.paint import textured_material

SIZE = 512
COLUMN = SIZE // 4
MARGIN = 6
SNOW_COLUMNS = (0.6, 0.7, 0.85)
NEEDLE_COLUMN = 3
BARK_TOP = 0.2
NOTCH_REACH = 0.62
SEED = 11
FRINGE = 0.14
CLUMP_SHADE = 0.7
NEEDLE_TEETH = 36
NEEDLE_DEEP = np.array((0x14, 0x2c, 0x20)) / 255
NEEDLE = np.array((0x2c, 0x50, 0x34)) / 255
NEEDLE_TIP = np.array((0x4a, 0x6e, 0x3c)) / 255
SNOW = np.array((0xf6, 0xf9, 0xff)) / 255
SNOW_SHADE = np.array((0xb4, 0xc6, 0xe2)) / 255
BARK = np.array((0x4a, 0x35, 0x28)) / 255
BARK_DARK = np.array((0x2e, 0x21, 0x19)) / 255
BARK_FISSURE = np.array((0x16, 0x0f, 0x0b)) / 255
BARK_RIDGE = np.array((0x76, 0x5c, 0x48)) / 255


def column_u(column, local_u):
    left = column * COLUMN + MARGIN
    return (left + local_u * (COLUMN - 2 * MARGIN)) / SIZE


def radial_v(reach):
    return 0.98 - 0.96 * reach


def value_noise(rng, cells, u, v):
    grid = rng.random((cells[1] + 1, cells[0] + 1))
    x, y = u * cells[0], v * cells[1]
    x0 = np.minimum(np.floor(x).astype(int), cells[0] - 1)
    y0 = np.minimum(np.floor(y).astype(int), cells[1] - 1)
    fx, fy = x - x0, y - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    top = grid[y0, x0] * (1 - fx) + grid[y0, x0 + 1] * fx
    bottom = grid[y0 + 1, x0] * (1 - fx) + grid[y0 + 1, x0 + 1] * fx
    return top * (1 - fy) + bottom * fy


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def needles(rng, u, reach):
    strokes = value_noise(rng, (40, 5), u, np.clip(reach, 0, 1))
    tint = mix(NEEDLE_DEEP, NEEDLE, strokes)
    return mix(tint, NEEDLE_TIP, np.clip((reach - 0.75) * 3, 0, 1) * strokes)


def branch_edge(u):
    spine = np.minimum(u, 1 - u) * 2
    return 1 - (1 - NOTCH_REACH) * spine


def fringe_alpha(rng, u, reach):
    teeth = np.abs(u * NEEDLE_TEETH % 1 - 0.5) * 2
    needles_out = 0.55 * teeth + 0.45 * value_noise(rng, (56, 3), u, np.clip(reach, 0, 1))
    return (reach < branch_edge(u) - FRINGE * needles_out).astype(float)


def branch(rng, u, reach, snow_line):
    spine = np.minimum(u, 1 - u) * 2
    colour = needles(rng, u, reach)
    lumps = value_noise(rng, (12, 6), u, np.clip(reach, 0, 1)) - 0.5
    limit = snow_line * (1 - 0.35 * spine) + 0.2 * lumps
    sprinkle = value_noise(rng, (28, 14), u, np.clip(reach, 0, 1)) > 0.86
    shade = np.clip((reach - limit + 0.18) / 0.18, 0, 1) * 0.8 + spine * 0.25
    clumps = value_noise(rng, (16, 9), u, np.clip(reach, 0, 1))
    crevice = np.clip((0.5 - clumps) / 0.3, 0, 1) * CLUMP_SHADE
    snow = mix(SNOW, SNOW_SHADE, np.clip(shade + crevice, 0, 1))
    covered = (reach < limit) | (sprinkle & (reach < limit + 0.2))
    return np.where(covered[..., None], snow, colour)


def bark(rng, u, v):
    streaks = value_noise(rng, (24, 2), u, v / BARK_TOP)
    plates = value_noise(rng, (40, 6), u, v / BARK_TOP)
    colour = mix(BARK_DARK, BARK, streaks)
    colour = mix(colour, BARK_RIDGE, np.clip((plates - 0.6) / 0.25, 0, 1))
    return mix(colour, BARK_FISSURE, np.clip((0.35 - plates) / 0.15, 0, 1))


def branch_pixels():
    rng = np.random.default_rng(SEED)
    v, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE
    reach = (0.98 - v) / 0.96
    pixels = np.zeros((SIZE, SIZE, 4))
    pixels[..., 3] = 1.0
    for column, snow_line in enumerate(SNOW_COLUMNS):
        span = slice(column * COLUMN, (column + 1) * COLUMN)
        local = np.clip((x[:, span] * SIZE - column * COLUMN - MARGIN) / (COLUMN - 2 * MARGIN), 0, 1)
        pixels[:, span, :3] = branch(rng, local, reach[:, span], snow_line)
        pixels[:, span, 3] = fringe_alpha(rng, local, reach[:, span])
    span = slice(NEEDLE_COLUMN * COLUMN, SIZE)
    local = (x[:, span] * SIZE - NEEDLE_COLUMN * COLUMN) / COLUMN
    is_bark = v[:, span] < BARK_TOP
    pixels[:, span, :3] = np.where(is_bark[..., None],
                                   bark(rng, local, v[:, span]),
                                   needles(rng, local, reach[:, span]))
    pixels[:, span, 3] = np.where(is_bark, 1.0, fringe_alpha(rng, local, reach[:, span]))
    return pixels


def branch_image():
    image = bpy.data.images.get('spruce_branches')
    if image:
        return image
    image = bpy.data.images.new('spruce_branches', SIZE, SIZE, alpha=True)
    image.pixels.foreach_set(branch_pixels().astype(np.float32).ravel())
    image.pack()
    return image


def branch_material(name):
    material = textured_material(name, branch_image())
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    texture = next(n for n in nodes if n.type == 'TEX_IMAGE')
    cut = nodes.new('ShaderNodeMath')
    cut.operation = 'ROUND'
    links.new(texture.outputs['Alpha'], cut.inputs[0])
    links.new(cut.outputs['Value'], nodes['Principled BSDF'].inputs['Alpha'])
    material.surface_render_method = 'DITHERED'
    return material
