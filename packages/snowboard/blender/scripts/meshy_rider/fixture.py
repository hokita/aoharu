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
    'headfront': ('Head', (0, -0.10, 1.50), (0, -0.15, 1.50)),
    'LeftShoulder': ('Spine', (0.03, 0, 1.30), (0.16, 0, 1.30)),
    'LeftArm': ('LeftShoulder', (0.16, 0, 1.30), (0.36, 0, 1.30)),
    'LeftForeArm': ('LeftArm', (0.36, 0, 1.30), (0.58, 0, 1.30)),
    'LeftHand': ('LeftForeArm', (0.58, 0, 1.30), (0.66, 0, 1.30)),
    'RightShoulder': ('Spine', (-0.03, 0, 1.30), (-0.16, 0, 1.30)),
    'RightArm': ('RightShoulder', (-0.16, 0, 1.30), (-0.36, 0, 1.30)),
    'RightForeArm': ('RightArm', (-0.36, 0, 1.30), (-0.58, 0, 1.30)),
    'RightHand': ('RightForeArm', (-0.58, 0, 1.30), (-0.66, 0, 1.30)),
}
BOX = 0.06
TEXTURE_SIZE = 256
UV_TILES = 5
JACKET = (0.4, 0.55, 0.64, 1.0)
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


def jacket_material():
    image = bpy.data.images.new('base', TEXTURE_SIZE, TEXTURE_SIZE)
    image.pixels.foreach_set(JACKET * TEXTURE_SIZE * TEXTURE_SIZE)
    image.pack()
    material = bpy.data.materials.new('Material_0')
    material.use_nodes = True
    texture = material.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    shader = material.node_tree.nodes['Principled BSDF']
    material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    return material


def own_uv_tile(bm, faces, index):
    layer = bm.loops.layers.uv.active
    corner = Vector(divmod(index, UV_TILES)[::-1]) / UV_TILES
    for face in faces:
        for loop in face.loops:
            loop[layer].uv = corner + loop[layer].uv / UV_TILES


def build_body(rig):
    bm = bmesh.new()
    bm.loops.layers.uv.new()
    for index, (name, (_, head, tail)) in enumerate(BONES.items()):
        centre = (Vector(head) + Vector(tail)) / 2
        cube = bmesh.ops.create_cube(bm, size=BOX, matrix=Matrix.Translation(centre), calc_uvs=True)
        faces = {face for vert in cube['verts'] for face in vert.link_faces}
        own_uv_tile(bm, faces, index)
    mesh = bpy.data.meshes.new('Body')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(jacket_material())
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
