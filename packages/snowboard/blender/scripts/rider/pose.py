import math

import bpy
from mathutils import Euler, Matrix, Vector

from .rig import SIDES

FPS = 24
LOOP_FRAMES = 48
STANCE_FEET_X = 0.25
FOOT_TURN_DEGREES = {'L': 15.0, 'R': -9.0}
HIP_DROP = 0.12


def turn(origin, degrees_xyz):
    rotation = Euler([math.radians(d) for d in degrees_xyz], 'XYZ').to_matrix().to_4x4()
    return Matrix.Translation(origin) @ rotation @ Matrix.Translation(-Vector(origin))


def stance_rotations(phase):
    breath = math.sin(phase)
    sway = math.sin(phase * 0.5)
    rotations = {
        'hips': (6.0, 0.0, 12.0),
        'spine': (4.0 + 1.0 * breath, 0.0, 4.0),
        'chest': (2.0 - 1.5 * breath, 0.0, 6.0),
        'neck': (-4.0, 0.0, 6.0 + 2.0 * sway),
        'head': (-6.0 + 1.0 * breath, 3.0, 10.0 + 3.0 * sway),
    }
    for side, suffix in SIDES.items():
        rotations[f'shoulder.{suffix}'] = (0.0, 0.0, 0.0)
        rotations[f'upper_arm.{suffix}'] = (-14.0, 10.0 * side + 2 * breath * side, 0.0)
        rotations[f'forearm.{suffix}'] = (-28.0, 0.0, 0.0)
        rotations[f'hand.{suffix}'] = (-8.0, 0.0, 0.0)
    return rotations


def rest_layout(rig):
    return {bone.name: (bone.head_local.copy(), bone.tail_local.copy(),
                        bone.parent.name if bone.parent else None) for bone in rig.data.bones}


def upper_body_matrices(layout, phase):
    rotations = stance_rotations(phase)
    drop = Matrix.Translation((0.0, 0.0, -HIP_DROP - 0.008 * math.sin(phase)))
    world = {'root': Matrix.Identity(4)}
    for name, (head, _tail, parent) in layout.items():
        if name == 'root':
            continue
        base = world[parent] @ (drop if name == 'hips' else Matrix.Identity(4))
        world[name] = base @ turn(head, rotations.get(name, (0.0, 0.0, 0.0)))
    return layout, world


def knee_position(hip, ankle, upper, lower, pole):
    reach = ankle - hip
    distance = min(reach.length, upper + lower - 1e-4)
    along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance)
    height = math.sqrt(max(upper ** 2 - along ** 2, 0.0))
    direction = reach.normalized()
    bend = (pole - direction * pole.dot(direction)).normalized()
    return hip + direction * along + bend * height


def leg_points(layout, world, suffix, side):
    hip = world['hips'] @ layout[f'thigh.{suffix}'][0]
    rest_hip, rest_knee, rest_ankle, rest_toe = (
        layout[f'thigh.{suffix}'][0], layout[f'shin.{suffix}'][0],
        layout[f'foot.{suffix}'][0], layout[f'foot.{suffix}'][1])
    ankle = Vector((STANCE_FEET_X * side, 0.0, rest_ankle.z))
    knee = knee_position(hip, ankle, (rest_knee - rest_hip).length,
                         (rest_ankle - rest_knee).length, Vector((0.25 * side, -1.0, 0.0)))
    toe_turn = Matrix.Rotation(math.radians(FOOT_TURN_DEGREES[suffix]), 3, 'Z')
    toe = ankle + toe_turn @ (rest_toe - rest_ankle)
    return {f'thigh.{suffix}': (hip, knee), f'shin.{suffix}': (knee, ankle),
            f'foot.{suffix}': (ankle, toe)}


def frame_targets(layout, phase):
    layout, world = upper_body_matrices(layout, phase)
    targets = {}
    for name, (head, tail, _parent) in layout.items():
        targets[name] = (world[name] @ head, world[name] @ tail, world[name].to_3x3())
    for side, suffix in SIDES.items():
        for name, (head, tail) in leg_points(layout, world, suffix, side).items():
            targets[name] = (head, tail, None)
    return targets


def aimed_matrix(bone, head, tail, rotation):
    rest = bone.matrix_local.to_3x3()
    y = (tail - head).normalized()
    x_hint = (rotation @ rest.col[0]) if rotation is not None else rest.col[0]
    x = (x_hint - y * x_hint.dot(y)).normalized()
    z = x.cross(y)
    matrix = Matrix((x, y, z)).transposed().to_4x4()
    matrix.translation = head
    return matrix


def key_stance(rig):
    action = bpy.data.actions.new('stance_idle')
    rig.animation_data_create().action = action
    layout = rest_layout(rig)
    for frame in range(1, LOOP_FRAMES + 2):
        phase = 2 * math.pi * (frame - 1) / LOOP_FRAMES
        targets = frame_targets(layout, phase)
        for name in layout:
            bone = rig.pose.bones[name]
            head, tail, rotation = targets[name]
            bone.rotation_mode = 'QUATERNION'
            bone.matrix = aimed_matrix(bone.bone, head, tail, rotation)
            bpy.context.view_layer.update()
            bone.keyframe_insert('location', frame=frame)
            bone.keyframe_insert('rotation_quaternion', frame=frame)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start, scene.frame_end = 1, LOOP_FRAMES + 1
    scene.frame_set(1)
    return action
