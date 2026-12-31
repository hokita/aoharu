import bpy

from .garment_bake import bake_from, bake_occlusion, pack_orm
from .garment_mesh import SPECS, shape_garment, wire_maps
from .garment_palette import garment_samples
from .palette import apply_palette, load_palette
from .garment_uv import unwrap_garment, unwrap_head
from .garments import face_samples, garment_regions, label_garments
from .parts import split_by_label
from .skin import reskin
from .source_mesh import DETAIL_REACH, import_mesh, merge_seams, register, swap_body

FACE_SCALE = 2.2
ORM_SHARE = 2
HEAD = 'head'
SKIN = 'skin'


def weighted_body(rigged, mesh):
    bpy.ops.import_scene.gltf(filepath=str(rigged))
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = next(child for child in rig.children if child.type == 'MESH')
    swap_body(rig, body, mesh)
    reskin(rig, body)
    return rig, body


def skin_faces(head, body, masks, pixels):
    regions, _ = face_samples(head, body, {SKIN: masks[SKIN]}, pixels)
    return {index for index, region in enumerate(regions) if region == SKIN}


def fresh_material(part):
    material = bpy.data.materials.new(part.name)
    material.use_nodes = True
    part.data.materials.clear()
    part.data.materials.append(material)
    return material


def bake_garment(high, part):
    size = SPECS[part.name].texture
    orm_size = size // ORM_SHARE
    base = bake_from(high, part, 'DIFFUSE', size, DETAIL_REACH)
    normal = bake_from(high, part, 'NORMAL', size, DETAIL_REACH)
    roughness = bake_from(high, part, 'ROUGHNESS', orm_size, DETAIL_REACH)
    high.hide_render = True
    try:
        occlusion = bake_occlusion(part, orm_size)
    finally:
        high.hide_render = False
    orm = pack_orm(f'{part.name}_orm', occlusion, roughness, orm_size)
    for image in (roughness, occlusion):
        bpy.data.images.remove(image)
    wire_maps(fresh_material(part), base, normal, orm)


def wear_paletted_texture(high, body):
    high.data.materials.clear()
    high.data.materials.append(body.data.materials[0])
    high.data.polygons.foreach_set('material_index', [0] * len(high.data.polygons))


def export(parts, out):
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True, export_image_format='AUTO')


def prepare_garments(rigged, mesh, original, out):
    rig, body = weighted_body(rigged, mesh)
    high, _ = import_mesh(original)
    register(high, body)
    merge_seams(high)
    masks, pixels = garment_regions(body)
    labels = label_garments(high, body, rig, masks, pixels)
    samples = apply_palette(body, load_palette())
    wear_paletted_texture(high, body)
    parts = split_by_label(high, labels)
    for name, part in parts.items():
        shape_garment(part, SPECS[name])
        if name == HEAD:
            unwrap_head(part, skin_faces(part, body, masks, pixels), FACE_SCALE)
        else:
            unwrap_garment(part)
    for part in parts.values():
        bake_garment(high, part)
    moved = {'regions': garment_samples(body, parts, samples)}
    for obj in [o for o in bpy.data.objects if o not in parts.values()]:
        bpy.data.objects.remove(obj)
    export(list(parts.values()), out)
    return moved
