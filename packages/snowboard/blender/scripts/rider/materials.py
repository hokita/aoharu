import bpy

PALETTE = {
    'skin': '#f7dccb',
    'hair': '#1d2130',
    'hair_tip': '#3f78a8',
    'cream': '#e9e3d4',
    'lens': '#2f56b0',
    'jacket': '#6f93ae',
    'jacket_shade': '#5d7f99',
    'orange': '#d4692a',
    'black': '#1c1d21',
    'pants': '#34353c',
    'sole': '#8b8d92',
    'mouth': '#b5534f',
}


def srgb_to_linear(channel):
    if channel <= 0.04045:
        return channel / 12.92
    return ((channel + 0.055) / 1.055) ** 2.4


def hex_to_linear(code):
    rgb = [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [srgb_to_linear(c) for c in rgb] + [1.0]


def principled(name):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    return material, material.node_tree.nodes['Principled BSDF']


def flat(name, code, roughness=0.8):
    material, bsdf = principled(name)
    bsdf.inputs['Base Color'].default_value = hex_to_linear(code)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = 0.0
    return material


def textured(name, image, roughness=0.8):
    material, bsdf = principled(name)
    node = material.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    node.interpolation = 'Linear'
    material.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = roughness
    return material


def create_palette():
    for name, code in PALETTE.items():
        flat(name, code, roughness=0.35 if name == 'lens' else 0.8)
