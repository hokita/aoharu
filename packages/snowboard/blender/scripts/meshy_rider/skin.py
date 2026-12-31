import bmesh
import bpy
from mathutils import Vector

SHELL_MERGE_DISTANCE = 0.002
MARKER_BONES = {'headfront'}
TORSO_CORE = 0.8
BAND_BLEND = 0.05
NECK_CLEARANCE = 0.08
ARM_PARTS = ('Arm', 'Hand')


class SkinningFailed(RuntimeError):
    pass


def stop_tip_bones_deforming(rig):
    for bone in rig.data.bones:
        if not bone.children:
            bone.use_deform = False


def merged_proxy(body):
    proxy = body.copy()
    proxy.data = body.data.copy()
    proxy.modifiers.clear()
    proxy.vertex_groups.clear()
    bpy.context.scene.collection.objects.link(proxy)
    bm = bmesh.new()
    bm.from_mesh(proxy.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=SHELL_MERGE_DISTANCE)
    bm.to_mesh(proxy.data)
    bm.free()
    return proxy


def heat_weights(rig, proxy):
    bpy.ops.object.select_all(action='DESELECT')
    proxy.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    shown = rig.data.pose_position
    rig.data.pose_position = 'REST'
    try:
        bpy.context.view_layer.update()
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    finally:
        rig.data.pose_position = shown
    proxy.modifiers.clear()
    if not proxy.vertex_groups or any(not v.groups for v in proxy.data.vertices):
        raise SkinningFailed('bone heat left vertices without weights')


def transfer_weights(proxy, body):
    body.vertex_groups.clear()
    for group in proxy.vertex_groups:
        body.vertex_groups.new(name=group.name)
    transfer = body.modifiers.new('transfer', 'DATA_TRANSFER')
    transfer.object = proxy
    transfer.use_vert_data = True
    transfer.data_types_verts = {'VGROUP_WEIGHTS'}
    transfer.vert_mapping = 'POLYINTERP_NEAREST'
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_move_to_index(modifier=transfer.name, index=0)
    bpy.ops.object.modifier_apply(modifier=transfer.name)


def normalise(body):
    for vertex in body.data.vertices:
        total = sum(g.weight for g in vertex.groups)
        if total <= 0:
            raise SkinningFailed(f'vertex {vertex.index} has no weight')
        for g in vertex.groups:
            g.weight /= total


def smoothstep(low, high, value):
    share = min(max((value - low) / (high - low), 0.0), 1.0)
    return share * share * (3 - 2 * share)


def spine_chain(rig):
    bone = next(b for b in rig.data.bones if b.name.endswith('Hips'))
    chain = [bone]
    while True:
        upper = next((c for c in bone.children if 'Spine' in c.name or c.name.endswith('Neck')), None)
        if upper is None or upper.name.endswith('Neck'):
            return chain, upper
        chain.append(upper)
        bone = upper


class TorsoBand:
    def __init__(self, rig):
        self.chain, neck = spine_chain(rig)
        self.base = self.chain[0].head_local.copy()
        self.up = (neck.head_local - self.base).normalized()
        self.top = (neck.head_local - self.base).length
        shoulder = next(b for b in rig.data.bones if b.name.endswith('LeftArm')).head_local - self.base
        side = shoulder - self.up * shoulder.dot(self.up)
        self.half_width = side.length
        self.side = side.normalized()
        self.heights = [(b.head_local - self.base).dot(self.up) for b in self.chain]

    def extents(self, point):
        offset = point - self.base
        height = offset.dot(self.up)
        across = abs(offset.dot(self.side))
        inside = 1 - smoothstep(self.half_width * TORSO_CORE, self.half_width, across)
        above_hips = smoothstep(-BAND_BLEND, BAND_BLEND, height)
        arm_block = inside * above_hips * (1 - smoothstep(self.top, self.top + BAND_BLEND, height))
        share = inside * above_hips * (1 - smoothstep(self.top - NECK_CLEARANCE, self.top, height))
        return arm_block, share

    def weights(self, point):
        height = (point - self.base).dot(self.up)
        joints = list(zip(self.chain, self.heights))
        if height <= joints[0][1]:
            return {joints[0][0].name: 1.0}
        for (lower, low), (upper, high) in zip(joints, joints[1:]):
            if height <= high:
                share = (height - low) / (high - low)
                return {lower.name: 1 - share, upper.name: share}
        return {joints[-1][0].name: 1.0}


def is_arm(name):
    return any(part in name for part in ARM_PARTS)


def blend_torso(heat, arm_block, share, spine):
    kept = {name: weight * (1 - arm_block) if is_arm(name) else weight for name, weight in heat.items()}
    total = sum(kept.values())
    if total <= 0:
        kept, total = dict(spine), 1.0
    kept = {name: weight / total for name, weight in kept.items() if weight > 0}
    names = set(kept) | (set(spine) if share > 0 else set())
    return {name: (1 - share) * kept.get(name, 0.0) + share * spine.get(name, 0.0) for name in names}


def follow_spine_in_torso(rig, body):
    band = TorsoBand(rig)
    to_rig = rig.matrix_world.inverted() @ body.matrix_world
    groups = {g.name: g for g in body.vertex_groups}
    for name in (b.name for b in band.chain):
        groups.setdefault(name, body.vertex_groups.new(name=name))
    names = {g.index: g.name for g in body.vertex_groups}
    for vertex in body.data.vertices:
        point = to_rig @ Vector(vertex.co)
        arm_block, share = band.extents(point)
        if arm_block <= 0:
            continue
        heat = {names[g.group]: g.weight for g in vertex.groups}
        blended = blend_torso(heat, arm_block, share, band.weights(point))
        for name in set(heat) | set(blended):
            groups[name].add([vertex.index], blended.get(name, 0.0), 'REPLACE')


def keep_markers_as_joints(rig):
    for name in MARKER_BONES & set(rig.data.bones.keys()):
        rig.data.bones[name].use_deform = True


def foot_parts(side):
    return (f'{side}Foot', f'{side}ToeBase')


def rigid_boot_side(rig, body, foot, side):
    ankle = (rig.matrix_world @ foot.head_local).z
    names = {group.index: group.name for group in body.vertex_groups}
    groups = list(body.vertex_groups)
    target = body.vertex_groups.get(foot.name) or body.vertex_groups.new(name=foot.name)
    for vertex in body.data.vertices:
        if not vertex.groups or (body.matrix_world @ vertex.co).z >= ankle:
            continue
        strongest = names[max(vertex.groups, key=lambda g: g.weight).group]
        if not strongest.endswith(foot_parts(side)):
            continue
        for group in groups:
            group.remove([vertex.index])
        target.add([vertex.index], 1.0, 'REPLACE')


def rigid_boots(rig, body):
    for side in ('Left', 'Right'):
        foot = next((bone for bone in rig.data.bones if bone.name.endswith(f'{side}Foot')), None)
        if foot:
            rigid_boot_side(rig, body, foot, side)


def reskin(rig, body):
    stop_tip_bones_deforming(rig)
    proxy = merged_proxy(body)
    try:
        heat_weights(rig, proxy)
        transfer_weights(proxy, body)
    finally:
        bpy.data.objects.remove(proxy)
    follow_spine_in_torso(rig, body)
    rigid_boots(rig, body)
    normalise(body)
    keep_markers_as_joints(rig)
