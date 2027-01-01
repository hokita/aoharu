import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform, intersect_point_line
from mathutils.kdtree import KDTree

from .head_neck import neck_marked
from .head_skin import below_head_joint, rigid_head
from .head_swap import face_colours, skin_by_colour
from .skin import (
    TorsoBand,
    follow_spine_in_torso,
    heat_weights,
    is_arm,
    keep_markers_as_joints,
    merged_proxy,
    rigid_boots,
    stop_tip_bones_deforming,
    transfer_weights,
)

INFLUENCES = 4
SEAM_GAP = 0.02
MIN_WEIGHT = 0.01
SLEEVE_BLEND = 0.06
SEAM_REACH = 0.03
CUFF_FADE = 0.04
HEM_BAND = 0.12
THIGH = 'UpLeg'
HIPS = 'Hips'
TORSO_PART = 'jacket'
BOOTS_PART = 'boots'
PANTS_PART = 'pants'
HEAD_PART = 'head'
LEG_SIDES = ('Left', 'Right')
OUTER = {'head': ('jacket',), 'pants': ('jacket',), 'gloves': ('jacket',)}
LAYERS = (('jacket', 'pants'),)


def segment_distance(point, segment):
    head, tail = segment
    closest, along = intersect_point_line(point, head, tail)
    if along < 0:
        closest = head
    elif along > 1:
        closest = tail
    return (point - closest).length


def smoothstep(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


def sleeve_share(point, arm_segments, core_segments, blend):
    arm = min(segment_distance(point, s) for s in arm_segments)
    core = min(segment_distance(point, s) for s in core_segments)
    return smoothstep((core - arm + blend) / (2 * blend))


def kept_sleeve_share(sleeve, block):
    return sleeve * (1 - block)


def vertex_weights(obj, index):
    names = {g.index: g.name for g in obj.vertex_groups}
    return {names[g.group]: g.weight for g in obj.data.vertices[index].groups}


def mix(first, second, share):
    return {k: share * first.get(k, 0.0) + (1 - share) * second.get(k, 0.0) for k in set(first) | set(second)}


def strongest(weights):
    top = sorted(((k, w) for k, w in weights.items() if w >= MIN_WEIGHT), key=lambda item: item[1], reverse=True)[:INFLUENCES]
    total = sum(w for _, w in top)
    return {k: w / total for k, w in top if w > 0} if total > 0 else {}


def set_weights(obj, index, weights):
    for group in obj.vertex_groups:
        group.remove([index])
    for name, weight in strongest(weights).items():
        group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
        group.add([index], weight, 'REPLACE')


def kd_tree(points):
    tree = KDTree(len(points))
    for index, point in enumerate(points):
        tree.insert(point, index)
    tree.balance()
    return tree


def boundary_indices(obj):
    counts = {}
    for polygon in obj.data.polygons:
        for key in polygon.edge_keys:
            counts[key] = counts.get(key, 0) + 1
    return sorted({i for key, n in counts.items() if n == 1 for i in key})


def match_seams(inner, outers, reach, matched_only=None):
    world = [inner.matrix_world @ v.co for v in inner.data.vertices]
    allowed = range(len(world)) if matched_only is None else matched_only
    targets = [(outer, kd_tree([outer.matrix_world @ v.co for v in outer.data.vertices])) for outer in outers]

    def nearest_outer(point):
        return min(((outer, *tree.find(point)[1:]) for outer, tree in targets), key=lambda hit: hit[2])

    seam = [i for i in boundary_indices(inner) if i in allowed and nearest_outer(world[i])[2] <= SEAM_GAP]
    if not seam:
        return 0
    seam_tree = kd_tree([world[i] for i in seam])
    matched = 0
    for index, point in enumerate(world):
        if index not in allowed:
            continue
        distance = seam_tree.find(point)[2]
        if distance > reach:
            continue
        outer, outer_index, _ = nearest_outer(point)
        share = smoothstep(1 - distance / reach)
        set_weights(inner, index, mix(vertex_weights(outer, outer_index), vertex_weights(inner, index), share))
        matched += 1
    return matched


def shins(rig):
    world = rig.matrix_world
    found = {}
    for side in LEG_SIDES:
        bone = next((b for b in rig.data.bones if b.name.endswith(f'{side}Leg') and not b.name.endswith('UpLeg')), None)
        if bone:
            ankle = world @ bone.tail_local
            found[side] = (ankle, (world @ bone.head_local - ankle).normalized())
    return found


def nearest_shin(point, legs):
    def off_axis(side):
        ankle, up = legs[side]
        offset = point - ankle
        return (offset - up * offset.dot(up)).length
    return min(legs, key=off_axis)


def height_on_shin(point, shin):
    ankle, up = shin
    return (point - ankle).dot(up)


def follow_boots(rig, pants, boots):
    legs = shins(rig)
    if not legs:
        return
    boot_points = [boots.matrix_world @ v.co for v in boots.data.vertices]
    tree = kd_tree(boot_points)
    tops = {}
    for point in boot_points:
        side = nearest_shin(point, legs)
        tops[side] = max(tops.get(side, float('-inf')), height_on_shin(point, legs[side]))
    for vert in pants.data.vertices:
        point = pants.matrix_world @ vert.co
        side = nearest_shin(point, legs)
        if side not in tops:
            continue
        share = 1 - smoothstep((height_on_shin(point, legs[side]) - tops[side]) / CUFF_FADE)
        if share <= 0:
            continue
        boot_index = tree.find(point)[1]
        set_weights(pants, vert.index, mix(vertex_weights(boots, boot_index), vertex_weights(pants, vert.index), share))


def world_points(obj):
    return [obj.matrix_world @ v.co for v in obj.data.vertices]


def surface_weights(source):
    bm = bmesh.new()
    bm.from_mesh(source.data)
    bm.transform(source.matrix_world)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm)
    triangles = [[v.index for v in face.verts] for face in bm.faces]
    corners = [v.co.copy() for v in bm.verts]
    bm.free()
    weights = [vertex_weights(source, index) for index in range(len(corners))]
    unit = (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))

    def at(point):
        hit, _, face, _ = tree.find_nearest(point)
        triangle = triangles[face]
        shares = barycentric_transform(hit, *(corners[i] for i in triangle), *unit)
        blended = {}
        for share, index in zip(shares, triangle):
            for name, weight in weights[index].items():
                blended[name] = blended.get(name, 0.0) + share * weight
        return blended
    return at


def take_from_surface(target, source, rim_tree, band):
    sample = surface_weights(source)
    for vert in target.data.vertices:
        point = target.matrix_world @ vert.co
        share = 1 - smoothstep(rim_tree.find(point)[2] / band)
        if share > 0:
            set_weights(target, vert.index, mix(sample(point), vertex_weights(target, vert.index), share))


def follow_layer_beneath(outer, inner, band=HEM_BAND):
    inner_tree = kd_tree(world_points(inner))
    outer_points = world_points(outer)
    rim = [i for i in boundary_indices(outer) if inner_tree.find(outer_points[i])[2] <= SEAM_GAP]
    if not rim:
        return
    rim_tree = kd_tree([outer_points[i] for i in rim])
    take_from_surface(inner, outer, rim_tree, band)


def skin_vertices(part):
    skin = skin_by_colour(face_colours(part))
    return {v for polygon in part.data.polygons if skin[polygon.index] for v in polygon.vertices}


def neck_skin(rig, part):
    return below_head_joint(rig, part, skin_vertices(part) | neck_marked(part))


def heat_skin(rig, part):
    proxy = merged_proxy(part)
    try:
        heat_weights(rig, proxy)
        transfer_weights(proxy, part)
    finally:
        bpy.data.objects.remove(proxy)


def deform_segments(rig):
    world = rig.matrix_world
    bones = [(b.name, (world @ b.head_local, world @ b.tail_local)) for b in rig.data.bones if b.use_deform]
    return [s for n, s in bones if is_arm(n)], [s for n, s in bones if not is_arm(n)]


def torso_with_sleeves(rig, jacket, blend):
    arms, core = deform_segments(rig)
    band = TorsoBand(rig)
    to_rig = rig.matrix_world.inverted() @ jacket.matrix_world
    kept = {}
    for vert in jacket.data.vertices:
        point = jacket.matrix_world @ vert.co
        block = band.extents(to_rig @ vert.co)[0]
        share = kept_sleeve_share(sleeve_share(point, arms, core, blend), block)
        if share > 0:
            kept[vert.index] = (vertex_weights(jacket, vert.index), share)
    follow_spine_in_torso(rig, jacket)
    for index, (heat, share) in kept.items():
        set_weights(jacket, index, mix(heat, vertex_weights(jacket, index), share))


def off_the_thighs(rig, part):
    hips = next(bone.name for bone in rig.data.bones if bone.name.endswith(HIPS))
    for vert in part.data.vertices:
        weights = vertex_weights(part, vert.index)
        thigh = sum(weight for name, weight in weights.items() if name.endswith(THIGH))
        if thigh > 0:
            kept = {name: weight for name, weight in weights.items() if not name.endswith(THIGH)}
            kept[hips] = kept.get(hips, 0.0) + thigh
            set_weights(part, vert.index, kept)


def tidy(part):
    for vert in part.data.vertices:
        set_weights(part, vert.index, vertex_weights(part, vert.index))


def follow_rig(rig, part):
    part.modifiers.clear()
    world = part.matrix_world.copy()
    part.parent = rig
    part.matrix_world = world
    part.modifiers.new('Armature', 'ARMATURE').object = rig


def skin_parts(rig, parts, blend=SLEEVE_BLEND, reach=SEAM_REACH):
    stop_tip_bones_deforming(rig)
    for name, part in parts.items():
        if name == HEAD_PART:
            rigid_head(rig, part, skin_vertices(part) | neck_marked(part))
        else:
            heat_skin(rig, part)
        if name == TORSO_PART:
            torso_with_sleeves(rig, part, blend)
            off_the_thighs(rig, part)
        if name == BOOTS_PART:
            rigid_boots(rig, part)
        tidy(part)
    if PANTS_PART in parts and BOOTS_PART in parts:
        follow_boots(rig, parts[PANTS_PART], parts[BOOTS_PART])
    for inner, outers in OUTER.items():
        present = [parts[o] for o in outers if o in parts]
        if inner in parts and present:
            match_seams(parts[inner], present, reach, neck_skin(rig, parts[inner]) if inner == HEAD_PART else None)
    for outer, inner in LAYERS:
        if outer in parts and inner in parts:
            follow_layer_beneath(parts[outer], parts[inner])
    for part in parts.values():
        follow_rig(rig, part)
    keep_markers_as_joints(rig)
