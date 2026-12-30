import numpy as np


def base_colour_image(body):
    for material in body.data.materials:
        shader = material.node_tree.nodes.get('Principled BSDF')
        links = shader.inputs['Base Color'].links if shader else []
        if links and links[0].from_node.type == 'TEX_IMAGE':
            return links[0].from_node.image
    raise RuntimeError(f'{body.name} has no base colour texture')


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


def uv_islands(body, faces):
    uv = body.data.uv_layers.active.data
    loops = body.data.loops
    parent = list(range(len(faces)))

    def root(index):
        while parent[index] != index:
            parent[index] = parent[parent[index]]
            index = parent[index]
        return index

    owner = {}
    for index, face in enumerate(faces):
        for loop in face.loop_indices:
            key = (loops[loop].vertex_index, round(uv[loop].uv.x, 6), round(uv[loop].uv.y, 6))
            if key in owner:
                parent[root(index)] = root(owner[key])
            else:
                owner[key] = index
    islands = {}
    for index, face in enumerate(faces):
        islands.setdefault(root(index), []).append(face)
    return list(islands.values())
