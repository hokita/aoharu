import json
import pathlib

import bpy
from mathutils import Matrix, Vector

from .feet import FRONT, REAR, SIDES, frames, pose_bone, use_action

BINDING_HEIGHT = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'board.json').read_text())['bindingHeight']
MEAN_BINDING_HEIGHT = (BINDING_HEIGHT['front'] + BINDING_HEIGHT['rear']) / 2
UP = Vector((0, 0, 1))
SOLE_DEPTH = 0.06
PART_SHARE = 1 / 3


def board_frame(front, back):
    along = (front - back).normalized()
    side = Vector((along.x, along.y, 0)).normalized().cross(UP)
    up = side.cross(along)
    return Matrix((along, side, up)).transposed()


def foot_matrix(rig, side):
    return rig.matrix_world @ pose_bone(rig, f'{side}Foot').matrix


def ankles(rig):
    return [foot_matrix(rig, side).translation for side in (FRONT, REAR)]


def sole_points(front, back):
    level = board_frame(front - UP * BINDING_HEIGHT['front'], back - UP * BINDING_HEIGHT['rear'])
    up = level.col[2]
    return front - up * BINDING_HEIGHT['front'], back - up * BINDING_HEIGHT['rear']


def rest_feet(rig):
    def rest(side):
        return (rig.matrix_world @ pose_bone(rig, f'{side}Foot').bone.matrix_local).to_3x3().normalized()

    front, back = (rig.matrix_world @ pose_bone(rig, f'{side}Foot').bone.head_local for side in (FRONT, REAR))
    frame = board_frame(front, back - UP * (back - front).dot(UP)).inverted()
    return {side: frame @ rest(side) for side in SIDES}


def key_flat(rig, side, turn, frame):
    bone = pose_bone(rig, f'{side}Foot')
    head = foot_matrix(rig, side).translation
    world = Matrix.Translation(head) @ turn.to_4x4()
    bone.matrix = rig.matrix_world.inverted() @ world
    bpy.context.view_layer.update()
    path = 'rotation_quaternion' if bone.rotation_mode == 'QUATERNION' else 'rotation_euler'
    bone.keyframe_insert(path, frame=frame)
    toes = next((b for b in rig.pose.bones if b.name.endswith(f'{side}ToeBase')), None)
    if toes:
        toes.matrix_basis = Matrix.Identity(4)
        toes.keyframe_insert('rotation_quaternion' if toes.rotation_mode == 'QUATERNION' else 'rotation_euler', frame=frame)


def flatten_feet(rig, action, rest):
    use_action(rig, action)
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        board = board_frame(*sole_points(*ankles(rig)))
        for side in SIDES:
            key_flat(rig, side, board @ rest[side], frame)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True


def board_top(board):
    return max((board.matrix_world @ vertex.co).z for vertex in board.data.vertices)


def foot_vertices(body):
    names = {group.index: group.name for group in body.vertex_groups}

    def side_of(vertex):
        if not vertex.groups:
            return None
        name = names[max(vertex.groups, key=lambda group: group.weight).group]
        return next((side for side in SIDES if side in name and ('Foot' in name or 'Toe' in name)), None)

    found = {side: [] for side in SIDES}
    for vertex in body.data.vertices:
        side = side_of(vertex)
        if side:
            found[side].append(vertex.index)
    return found


def heel_and_toe(points, board):
    along, side, up = board.col
    heights = [point.dot(up) for point in points]
    lowest = min(heights)
    sole = [point for point, height in zip(points, heights) if height < lowest + SOLE_DEPTH]
    across = [point.dot(side) for point in sole]
    start, end = min(across), max(across)
    part = (end - start) * PART_SHARE
    toe = min(point.dot(up) for point, a in zip(sole, across) if a <= start + part)
    heel = min(point.dot(up) for point, a in zip(sole, across) if a >= end - part)
    return heel, toe


def frame_gaps(rig, body, indices, top):
    front, back = sole_points(*ankles(rig))
    board = board_frame(front, back)
    plane = (front + back) / 2 + board.col[2] * top
    mesh = body.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    gaps = {}
    for side, label in ((FRONT, 'front'), (REAR, 'rear')):
        points = [body.matrix_world @ mesh.vertices[index].co - plane for index in indices[side]]
        heel, toe = heel_and_toe(points, board)
        gaps[f'{label} heel'] = heel
        gaps[f'{label} toe'] = toe
    body.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
    return gaps


def sole_gaps(rig, body, top):
    indices = foot_vertices(body)
    found = {}
    for action in sorted(bpy.data.actions, key=lambda action: action.name):
        use_action(rig, action)
        found[action.name] = {}
        for frame in frames(action):
            bpy.context.scene.frame_set(frame)
            found[action.name][frame] = frame_gaps(rig, body, indices, top)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
    return found
