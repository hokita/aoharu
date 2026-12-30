import bpy


def linear(hex_color):
    def channel(pair):
        c = int(pair, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (channel(hex_color[0:2]), channel(hex_color[2:4]), channel(hex_color[4:6]), 1.0)


def vertex_colour_material(name, roughness=0.9):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = roughness
    attribute = nodes.new('ShaderNodeVertexColor')
    attribute.layer_name = 'Col'
    material.node_tree.links.new(attribute.outputs['Color'], shader.inputs['Base Color'])
    return material


def textured_material(name, image, roughness=0.9):
    material = vertex_colour_material(name, roughness)
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    shader = nodes['Principled BSDF']
    shade = next(n for n in nodes if n.type == 'VERTEX_COLOR')
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = image
    multiply = nodes.new('ShaderNodeMix')
    multiply.data_type = 'RGBA'
    multiply.blend_type = 'MULTIPLY'
    multiply.inputs['Factor'].default_value = 1.0
    links.new(texture.outputs['Color'], multiply.inputs['A'])
    links.new(shade.outputs['Color'], multiply.inputs['B'])
    links.new(multiply.outputs['Result'], shader.inputs['Base Color'])
    return material


def solid_material(name, hex_color, roughness=0.9):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = linear(hex_color)
    shader.inputs['Roughness'].default_value = roughness
    return material


def finish(bm, name, materials):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for material in materials:
        mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def paint_faces(bm, colour_of):
    layer = bm.loops.layers.float_color.new('Col')
    for face in bm.faces:
        for loop in face.loops:
            loop[layer] = colour_of(face, loop)
