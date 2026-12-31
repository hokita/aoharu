from typing import NamedTuple

import bpy
from io_scene_gltf2.blender.com.material_helpers import create_settings_group, get_gltf_node_name

from .garment_bake import OCCLUSION_REACH
from .mesh import decimate, decimate_keeping
from .retopo import quad_retopo

TRIANGLE_BUDGET = 80_000
KEPT_SHARE = 0.2
QUAD_SMOOTHING = 8
EDGE_RELAX_STEPS = 6
OUTPUT_GROUP = get_gltf_node_name()


KEPT_EXTENT = 0.9


class GarmentCollapsed(RuntimeError):
    pass


def check_extent(name, before, after):
    if any(a < b * KEPT_EXTENT for b, a in zip(before, after)):
        raise GarmentCollapsed(f'{name} shrank from {tuple(before)} to {tuple(after)} while being reshaped')


class Spec(NamedTuple):
    method: str
    triangles: int
    texture: int
    occlusion_reach: float = OCCLUSION_REACH
    normal_share: int = 1


SPECS = {
    'head': Spec('decimate', 20_000, 2048, normal_share=2),
    'jacket': Spec('quads', 34_600, 2048),
    'pants': Spec('quads', 17_100, 1024, occlusion_reach=0.05),
    'gloves': Spec('decimate', 2_500, 512),
    'boots': Spec('decimate', 5_000, 1024),
}


def normal_size(spec):
    return spec.texture // spec.normal_share


def shape_garment(obj, spec, kept=None):
    before = tuple(obj.dimensions)
    reshape(obj, spec, kept)
    check_extent(obj.name, before, tuple(obj.dimensions))


def reshape(obj, spec, kept):
    if spec.method == 'quads':
        quad_retopo(obj, spec.triangles // 2, QUAD_SMOOTHING, EDGE_RELAX_STEPS)
    else:
        if kept is None:
            decimate(obj, spec.triangles)
        else:
            decimate_keeping(obj, spec.triangles, kept, KEPT_SHARE)
        for polygon in obj.data.polygons:
            polygon.use_smooth = True


def output_group():
    return bpy.data.node_groups.get(OUTPUT_GROUP) or create_settings_group(OUTPUT_GROUP)


def image_node(nodes, image):
    node = nodes.new('ShaderNodeTexImage')
    node.image = image
    return node


def wire_maps(material, base, normal, orm):
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes['Principled BSDF']
    links.new(image_node(nodes, base).outputs['Color'], shader.inputs['Base Color'])
    normal_map = nodes.new('ShaderNodeNormalMap')
    links.new(image_node(nodes, normal).outputs['Color'], normal_map.inputs['Color'])
    links.new(normal_map.outputs['Normal'], shader.inputs['Normal'])
    split = nodes.new('ShaderNodeSeparateColor')
    links.new(image_node(nodes, orm).outputs['Color'], split.inputs['Color'])
    output = nodes.new('ShaderNodeGroup')
    output.node_tree = output_group()
    links.new(split.outputs['Red'], output.inputs['Occlusion'])
    links.new(split.outputs['Green'], shader.inputs['Roughness'])
    links.new(split.outputs['Blue'], shader.inputs['Metallic'])
