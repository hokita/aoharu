import bpy
import numpy as np

from .cuffs import clean_cuffs
from .face_region import LANDMARKS, face_normals, face_region, transferred_region
from .hair_mask import mark_hair
from .head_neck import filler_faces, mark_neck
from .hair_tone import tone_hair
from .head_merge import joined
from .head_swap import face_colours, import_generated_head, skin_by_colour
from .mesh import decimate
from .face_tone import tone_face
from .fringe import trim_fringe
from .garment_bake import bake_from, bake_occlusion, pack_orm
from .garment_mesh import SPECS, normal_size, shape_garment, wire_maps
from .garment_palette import garment_samples
from .palette import apply_palette, load_palette
from .garment_uv import unwrap_garment, unwrap_head
from .garments import face_centres, face_neighbours, face_samples, garment_regions, label_garments
from .parts import bake_sources, grown, split_by_label, split_faces
from .retopo import surface_copy
from .skin import reskin
from .source_mesh import DETAIL_REACH, import_mesh, merge_seams, register, swap_body
from .uv import base_colour_image

FACE_SCALE = 2.2
UPLOAD_FACE_SCALE = 3.5
SEAM_RINGS = 2
ORM_SHARE = 2
HEAD = 'head'
FACE_TRIANGLES = 4_000
HAIR_TRIANGLES = 16_000
FILLER_TRIANGLES = 1_500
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


def carried_piece(head, source, faces, name):
    carried = grown(transferred_region(head, faces, source), face_neighbours(source), SEAM_RINGS)
    return split_faces(head, faces, f'{name}_high'), split_faces(source, carried, f'{name}_source')


def old_pieces(head, source, body, masks, pixels):
    region = head_region(head, body, masks, pixels)
    regions, _ = face_samples(head, body, masks, pixels)
    filler = filler_faces(region, regions, face_centres(head))
    return carried_piece(head, source, region, 'face'), carried_piece(head, source, filler, 'filler')


def generated_hair(path):
    source = import_generated_head(path, LANDMARKS)
    face = face_region(skin_by_colour(face_colours(source)), face_neighbours(source), face_centres(source), face_normals(source))
    hair = split_faces(source, ~face, 'hair_source')
    bpy.data.objects.remove(source)
    return hair


def reduced(obj, triangles):
    low = surface_copy(obj)
    decimate(low, triangles)
    for polygon in low.data.polygons:
        polygon.use_smooth = True
    return low


def merged_head(old_head, old_source, body, masks, pixels, generated):
    (face_high, face_source), (filler_high, filler_source) = old_pieces(old_head, old_source, body, masks, pixels)
    bpy.data.objects.remove(old_head)
    bpy.data.objects.remove(old_source)
    hair_source = generated_hair(generated)
    trim_fringe(hair_source, face_high)
    kept, face_end = joined(reduced(face_high, FACE_TRIANGLES), reduced(filler_high, FILLER_TRIANGLES), HEAD)
    head, filler_end = joined(kept, reduced(hair_source, HAIR_TRIANGLES), HEAD)
    face, filler = set(range(face_end)), set(range(face_end, filler_end))
    unwrap_head(head, face, FACE_SCALE)
    kept_source, _ = joined(face_source, filler_source, f'{HEAD}_kept_source')
    source, _ = joined(kept_source, hair_source, f'{HEAD}_source')
    bpy.data.objects.remove(face_high)
    bpy.data.objects.remove(filler_high)
    return source, head, face, filler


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
    normal = bake_from(source, part, 'NORMAL', normal_size(SPECS[part.name]), DETAIL_REACH)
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
    bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True, export_image_format='AUTO', export_attributes=True)


def prepare_garments(rigged, mesh, original, generated_head, out):
    body, high, labels, masks, pixels = labelled_source(rigged, mesh, original)
    palette = load_palette()
    samples = apply_palette(body, palette, covering=high, labelled_head=np.flatnonzero(labels == HEAD))
    wear_paletted_texture(high, body)
    sources = bake_sources(high, labels, face_neighbours(high), SEAM_RINGS)
    parts = split_by_label(high, labels)
    sources[HEAD], parts[HEAD], face, filler = merged_head(parts.pop(HEAD), sources[HEAD], body, masks, pixels, generated_head)
    for name, part in parts.items():
        if name != HEAD:
            shape_garment(part, SPECS[name])
            unwrap_garment(part)
    for name, part in parts.items():
        bake_garment(sources[name], part, list(parts.values()))
    clean_cuffs(parts['jacket'], base_colour_image(parts['jacket']), parts['gloves'])
    tone_face(parts[HEAD], face, sources[HEAD])
    hair = set(range(len(parts[HEAD].data.polygons))) - face - filler
    hair_samples = tone_hair(parts[HEAD], hair, palette)
    mark_hair(parts[HEAD], hair)
    mark_neck(parts[HEAD], filler)
    moved = {'regions': {**garment_samples(body, parts, samples), **hair_samples}}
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
