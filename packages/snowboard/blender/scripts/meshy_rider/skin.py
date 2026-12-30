import bmesh
import bpy

SHELL_MERGE_DISTANCE = 0.002
MARKER_BONES = {'headfront'}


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


def keep_markers_as_joints(rig):
    for name in MARKER_BONES & set(rig.data.bones.keys()):
        rig.data.bones[name].use_deform = True


def reskin(rig, body):
    stop_tip_bones_deforming(rig)
    proxy = merged_proxy(body)
    try:
        heat_weights(rig, proxy)
        transfer_weights(proxy, body)
    finally:
        bpy.data.objects.remove(proxy)
    normalise(body)
    keep_markers_as_joints(rig)
