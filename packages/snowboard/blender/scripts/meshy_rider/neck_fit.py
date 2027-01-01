import bpy
import numpy as np
from mathutils import Matrix, Vector

from .feet import frames, use_action

HEAD_SHARE = 0.42
SECTION_BAND = 0.015
CENTRE_LINE = 0.015
REST_TOLERANCE = 1e-6


def depth_span(points, height, band=SECTION_BAND, lateral=CENTRE_LINE):
    section = points[(np.abs(points[:, 0]) < lateral) & (np.abs(points[:, 2] - height) < band)]
    if not len(section):
        raise ValueError(f'no centre-line section at height {height:.3f}')
    forward = -section[:, 1]
    return float(forward.min()), float(forward.max())


def placed(points, head, share):
    back, front = depth_span(points, head.z)
    return Vector((head.x, -(back + share * (front - back)), head.z))


def chain_bone(rig, name):
    return next(bone for bone in rig.data.bones if bone.name.split(':')[-1] == name)


def anatomical_heads(rig, skull):
    head = chain_bone(rig, 'Head')
    top = placed(skull, head.head_local, HEAD_SHARE)
    neck = chain_bone(rig, 'Neck')
    chest = neck.parent.head_local
    share = (neck.head_local.z - chest.z) / (top.z - chest.z)
    return {
        neck.name: Vector((neck.head_local.x, chest.y + share * (top.y - chest.y), neck.head_local.z)),
        head.name: top,
    }


def depth(bone):
    count = 0
    while bone.parent:
        bone, count = bone.parent, count + 1
    return count


def rig_clips(rig):
    return [strip.action for track in rig.animation_data.nla_tracks for strip in track.strips]


def recorded_motion(rig):
    motion = {}
    for action in rig_clips(rig):
        use_action(rig, action)
        motion[action.name] = {}
        for frame in frames(action):
            bpy.context.scene.frame_set(frame)
            motion[action.name][frame] = {
                bone.name: (deformation(bone).to_quaternion(), bone.head.copy()) for bone in rig.pose.bones}
    return motion


def key_pose(bone, frame):
    path = 'rotation_quaternion' if bone.rotation_mode == 'QUATERNION' else 'rotation_euler'
    bone.keyframe_insert(path, frame=frame)
    if bone.parent is None:
        bone.keyframe_insert('location', frame=frame)


def rests(rig):
    return {bone.name: bone.matrix_local.copy() for bone in rig.data.bones}


def same_rest(first, second):
    return all(abs(a - b) <= REST_TOLERANCE for row_a, row_b in zip(first, second) for a, b in zip(row_a, row_b))


def moved_bones(before, after):
    return {name for name, rest in after.items() if not same_rest(rest, before[name])}


def rekeyed(rig, moved):
    return [bone for bone in rig.pose.bones if bone.name in moved or (bone.parent and bone.parent.name in moved)]


def replay(rig, motion, bones):
    ordered = sorted(bones, key=lambda bone: depth(bone.bone))
    for action in rig_clips(rig):
        use_action(rig, action)
        for frame, pose in motion[action.name].items():
            bpy.context.scene.frame_set(frame)
            for bone in ordered:
                rotation, head = pose[bone.name]
                rest = bone.bone.matrix_local.to_3x3()
                pivot = head if bone.parent is None else bone.head.copy()
                bone.matrix = Matrix.LocRotScale(pivot, rotation.to_matrix() @ rest, bone.matrix.to_scale())
                bpy.context.view_layer.update()
                key_pose(bone, frame)


def edit_rest(rig, edit):
    active = bpy.context.view_layer.objects.active
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    try:
        edit()
    finally:
        bpy.ops.object.mode_set(mode='OBJECT')
        bpy.context.view_layer.objects.active = active


def keep_deformation(rig, edit):
    if rig.animation_data is None:
        rig.animation_data_create()
    shown = rig.animation_data.action
    motion = recorded_motion(rig)
    before = rests(rig)
    edit_rest(rig, edit)
    replay(rig, motion, rekeyed(rig, moved_bones(before, rests(rig))))
    rig.animation_data.action = shown
    rig.animation_data.use_nla = True


def descendants(bone, skip):
    found = []
    for child in bone.children:
        if child.name not in skip:
            found.append(child)
            found.extend(descendants(child, skip))
    return found


def move_neck(rig, heads):
    def edit():
        bones = rig.data.edit_bones
        neck = bones[chain_bone(rig, 'Neck').name]
        head = bones[chain_bone(rig, 'Head').name]
        shift = heads[head.name] - head.head
        riders = descendants(head, heads)
        neck.use_connect = False
        head.use_connect = False
        neck.head = heads[neck.name]
        head.head = heads[head.name]
        head.tail = head.tail + shift
        neck.tail = head.head
        for bone in riders:
            bone.head = bone.head + shift
            bone.tail = bone.tail + shift
    return edit


def armature_points(rig, obj):
    to_rig = rig.matrix_world.inverted() @ obj.matrix_world
    return np.array([(to_rig @ vertex.co)[:] for vertex in obj.data.vertices])


def fit_neck(rig, skull):
    keep_deformation(rig, move_neck(rig, anatomical_heads(rig, skull)))


def deformation(bone):
    return bone.matrix.to_3x3() @ bone.bone.matrix_local.to_3x3().inverted()
