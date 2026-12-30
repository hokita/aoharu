import bmesh
import bpy
from mathutils import Matrix, Vector

BONES = {
    'Hips': (None, (0, 0, 0.95), (0, 0, 1.05)),
    'Spine': ('Hips', (0, 0, 1.05), (0, 0, 1.33)),
    'Neck': ('Spine', (0, 0, 1.33), (0, 0, 1.41)),
    'Head': ('Neck', (0, 0, 1.41), (0, 0, 1.66)),
    'LeftUpLeg': ('Hips', (0.12, 0, 0.92), (0.12, 0, 0.5)),
    'LeftLeg': ('LeftUpLeg', (0.12, 0, 0.5), (0.12, 0, 0.09)),
    'LeftFoot': ('LeftLeg', (0.12, 0, 0.09), (0.12, -0.12, 0.02)),
    'RightUpLeg': ('Hips', (-0.12, 0, 0.92), (-0.12, 0, 0.5)),
    'RightLeg': ('RightUpLeg', (-0.12, 0, 0.5), (-0.12, 0, 0.09)),
    'RightFoot': ('RightLeg', (-0.12, 0, 0.09), (-0.12, -0.12, 0.02)),
}
BOX = 0.06
CLIP_FRAMES = 24


def build_armature():
    data = bpy.data.armatures.new('Armature')
    rig = bpy.data.objects.new('Armature', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, head, tail) in BONES.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[parent]
            bone.use_connect = Vector(head) == data.edit_bones[parent].tail
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def build_body(rig):
    bm = bmesh.new()
    for name, (_, head, tail) in BONES.items():
        centre = (Vector(head) + Vector(tail)) / 2
        bmesh.ops.create_cube(bm, size=BOX, matrix=Matrix.Translation(centre))
    mesh = bpy.data.meshes.new('Body')
    bm.to_mesh(mesh)
    bm.free()
    body = bpy.data.objects.new('Body', mesh)
    bpy.context.scene.collection.objects.link(body)
    for index, name in enumerate(BONES):
        group = body.vertex_groups.new(name=name)
        group.add(range(index * 8, index * 8 + 8), 1.0, 'REPLACE')
    body.parent = rig
    body.modifiers.new('Armature', 'ARMATURE').object = rig
    return body


def build_rig():
    rig = build_armature()
    build_body(rig)
    return rig


def key_clip(rig, action_name, knee_bend, drift):
    rig.animation_data_create()
    action = bpy.data.actions.new(action_name)
    rig.animation_data.action = action
    for frame, amount in ((1, 0.0), (CLIP_FRAMES // 2, 1.0), (CLIP_FRAMES, 0.0)):
        for side in ('Left', 'Right'):
            leg = rig.pose.bones[f'{side}Leg']
            leg.rotation_mode = 'XYZ'
            leg.rotation_euler = (knee_bend * amount, 0, 0)
            leg.keyframe_insert('rotation_euler', frame=frame)
        hip = rig.pose.bones['LeftUpLeg']
        hip.rotation_mode = 'XYZ'
        hip.rotation_euler = (0, drift * amount, 0)
        hip.keyframe_insert('rotation_euler', frame=frame)
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 1, CLIP_FRAMES
    return action


def export(path, animations):
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format='GLB',
        export_yup=True,
        export_animations=animations,
        export_animation_mode='ACTIONS',
    )


def key_drift(rig, action, distance):
    rig.animation_data.action = action
    hips = rig.pose.bones['Hips']
    for frame, amount in ((1, 0.0), (CLIP_FRAMES, 1.0)):
        hips.location = (distance * amount, 0.1 * amount, distance * amount)
        hips.keyframe_insert('location', frame=frame)


def export_head(path):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=12, radius=0.2)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < -0.15], context='FACES')
    mesh = bpy.data.meshes.new('head')
    bm.to_mesh(mesh)
    bm.free()
    mesh.uv_layers.new()
    head = bpy.data.objects.new('head', mesh)
    bpy.context.scene.collection.objects.link(head)
    bpy.ops.object.select_all(action='DESELECT')
    head.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True)
    bpy.data.objects.remove(head)
