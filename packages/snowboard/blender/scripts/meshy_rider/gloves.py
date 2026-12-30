import numpy as np

HAND_WEIGHT = 0.5
DARK_LUMA = 0.3
SKIN_MIN_RED = 0.45
SKIN_MIN_WARMTH = 0.15


def base_colour_image(body):
    for material in body.data.materials:
        shader = material.node_tree.nodes.get('Principled BSDF')
        links = shader.inputs['Base Color'].links if shader else []
        if links and links[0].from_node.type == 'TEX_IMAGE':
            return links[0].from_node.image
    raise RuntimeError(f'{body.name} has no base colour texture')


def hand_faces(body):
    hands = {group.index for group in body.vertex_groups if 'Hand' in group.name}

    def on_hand(vertex):
        return sum(g.weight for g in vertex.groups if g.group in hands) >= HAND_WEIGHT

    verts = body.data.vertices
    return [p for p in body.data.polygons if all(on_hand(verts[i]) for i in p.vertices)]


def triangle_mask(mask, corners):
    height, width = mask.shape
    points = corners * (width, height)
    low = np.floor(points.min(axis=0)).astype(int).clip(0, (width - 1, height - 1))
    high = np.ceil(points.max(axis=0)).astype(int).clip(0, (width - 1, height - 1))
    xs, ys = np.meshgrid(np.arange(low[0], high[0] + 1) + 0.5, np.arange(low[1], high[1] + 1) + 0.5)
    a, b, c = points
    denominator = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(denominator) < 1e-12:
        return
    wa = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / denominator
    wb = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / denominator
    inside = (wa >= 0) & (wb >= 0) & (wa + wb <= 1)
    mask[low[1]:high[1] + 1, low[0]:high[0] + 1] |= inside


def uv_mask(body, faces, shape):
    mask = np.zeros(shape, dtype=bool)
    uv = body.data.uv_layers.active.data
    for face in faces:
        loops = [np.array(uv[i].uv) for i in face.loop_indices]
        for k in range(1, len(loops) - 1):
            triangle_mask(mask, np.array([loops[0], loops[k], loops[k + 1]]))
    return mask


def paint_gloves(body):
    faces = hand_faces(body)
    if not faces:
        return
    image = base_colour_image(body)
    width, height = image.size
    pixels = np.array(image.pixels[:], np.float32).reshape(height, width, 4)
    hand = uv_mask(body, faces, (height, width))
    red, green, blue = pixels[..., 0], pixels[..., 1], pixels[..., 2]
    luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue
    skin = (red > green) & (green > blue) & (red - blue > SKIN_MIN_WARMTH) & (red > SKIN_MIN_RED)
    dark = hand & (luma < DARK_LUMA)
    if not dark.any():
        raise RuntimeError('the hands have no dark glove texels to copy')
    pixels[hand & skin, :3] = np.median(pixels[dark, :3], axis=0)
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
