import bpy
import numpy as np

from .face_region import face_normals, face_region, transferred_region
from .face_tone import tone_face
from .garment_bake import bake_from, bake_occlusion, pack_orm
from .garment_mesh import SPECS, shape_garment, wire_maps
from .garment_palette import garment_samples
from .palette import apply_palette, load_palette
from .garment_uv import unwrap_garment, unwrap_head
from .garments import face_centres, face_neighbours, face_samples, garment_regions, label_garments
from .parts import bake_sources, split_by_label
from .retopo import surface_copy
from .skin import reskin
from .source_mesh import DETAIL_REACH, import_mesh, merge_seams, register, swap_body

FACE_SCALE = 2.2
UPLOAD_FACE_SCALE = 3.5
SEAM_RINGS = 2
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


def head_region(head, body, masks, pixels):
    skin = np.zeros(len(head.data.polygons), bool)
    skin[list(skin_faces(head, body, masks, pixels))] = True
    return face_region(skin, face_neighbours(head), face_centres(head), face_normals(head))


def shape_head(head, body, masks, pixels, face_scale=FACE_SCALE):
    high = surface_copy(head)
    region = head_region(head, body, masks, pixels)
    shape_garment(head, SPECS[HEAD], region)
    face = set(np.flatnonzero(transferred_region(high, region, head)).tolist())
    bpy.data.objects.remove(high)
    unwrap_head(head, face, face_scale)
    return face | skin_faces(head, body, masks, pixels)


def fresh_material(part):
    material = bpy.data.materials.new(part.name)
    material.use_nodes = True
    part.data.materials.clear()
    part.data.materials.append(material)
    return material


def bake_garment(source, part, parts):
    size = SPECS[part.name].texture
    orm_size = size // ORM_SHARE
    base = bake_from(source, part, 'DIFFUSE', size, DETAIL_REACH)
    normal = bake_from(source, part, 'NORMAL', size, DETAIL_REACH)
    roughness = bake_from(source, part, 'ROUGHNESS', orm_size, DETAIL_REACH)
    occlusion = bake_occlusion(part, [other for other in parts if other is not part], orm_size, reach=SPECS[part.name].occlusion_reach)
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
    body, high, labels, masks, pixels = labelled_source(rigged, mesh, original)
    samples = apply_palette(body, load_palette(), covering=high, labelled_head=np.flatnonzero(labels == HEAD))
    wear_paletted_texture(high, body)
    sources = bake_sources(high, labels, face_neighbours(high), SEAM_RINGS)
    parts = split_by_label(high, labels)
    toned = set()
    for name, part in parts.items():
        if name == HEAD:
            toned = shape_head(part, body, masks, pixels)
        else:
            shape_garment(part, SPECS[name])
            unwrap_garment(part)
    for name, part in parts.items():
        bake_garment(sources[name], part, list(parts.values()))
    tone_face(parts[HEAD], toned, sources[HEAD])
    moved = {'regions': garment_samples(body, parts, samples)}
    for obj in [o for o in bpy.data.objects if o not in parts.values()]:
        bpy.data.objects.remove(obj)
    export(list(parts.values()), out)
    return moved


def labelled_source(rigged, mesh, original):
    rig, body = weighted_body(rigged, mesh)
    high, _ = import_mesh(original)
    register(high, body)
    merge_seams(high)
    masks, pixels = garment_regions(body)
    labels = label_garments(high, body, rig, masks, pixels)
    return body, high, labels, masks, pixels


def export_face_weighted_head(rigged, mesh, original, out):
    body, high, labels, masks, pixels = labelled_source(rigged, mesh, original)
    head = split_by_label(high, labels)[HEAD]
    face = shape_head(head, body, masks, pixels, UPLOAD_FACE_SCALE)
    head.data.materials.clear()
    for obj in [o for o in bpy.data.objects if o is not head]:
        bpy.data.objects.remove(obj)
    export([head], out)
    return len(head.data.polygons), len(face)
