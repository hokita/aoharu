import numpy as np

ROUGHNESS = {
    'skin': 0.55,
    'hair': 0.45,
    'tips': 0.45,
    'crown_tips': 0.45,
    'jacket': 0.6,
    'accent': 0.6,
    'pants': 0.8,
    'gloves': 0.7,
    'boots': 0.55,
}
ROUGHNESS_CHANNEL = 1
METALLIC_CHANNEL = 2


def roughness_image(body):
    for material in body.data.materials:
        shader = material.node_tree.nodes.get('Principled BSDF')
        links = shader.inputs['Roughness'].links if shader else ()
        if links and links[0].from_node.type == 'SEPARATE_COLOR':
            source = links[0].from_node.inputs['Color'].links
            if source and source[0].from_node.type == 'TEX_IMAGE':
                return source[0].from_node.image
    return None


def resampled(mask, height, width):
    rows = np.arange(height) * mask.shape[0] // height
    cols = np.arange(width) * mask.shape[1] // width
    return mask[np.ix_(rows, cols)]


def paint_roughness(body, masks):
    image = roughness_image(body)
    if image is None:
        return
    width, height = image.size
    pixels = np.array(image.pixels[:], np.float32).reshape(height, width, 4)
    for name, mask in masks.items():
        if name in ROUGHNESS:
            region = resampled(mask, height, width)
            pixels[region, ROUGHNESS_CHANNEL] = ROUGHNESS[name]
            pixels[region, METALLIC_CHANNEL] = 0
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
