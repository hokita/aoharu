import math

import bpy
from mathutils import Quaternion, Vector

from .feet import FRONT, REAR, frames, pose_bone, use_action

KEEP_TWIST = 0.3
HEAD_PITCH = math.radians(-12)
HEAD_TOWARD_TOE = math.radians(15)
HEAD_TURN_LIMIT = math.radians(50)
NECK_SHARE = 0.4
ARM_REACH = 0.92
KEEP_ARM_MOTION = 0.35
ARM_DIRECTIONS = {FRONT: (0.75, 0.3, -0.8), REAR: (-0.3, 0.2, -0.9)}
ELBOW_HINT = (0.0, -0.6, -0.2)
HEEL_SIDE, TOE_SIDE = -1, 1
COUNTERBALANCE = {FRONT: (0.3, 0.5, 0.3), REAR: (0.0, 0.45, 0.2)}


class BoardFrame:
    def __init__(self, rig):
        self.up = (rig.matrix_world.to_3x3().inverted() @ Vector((0, 0, 1))).normalized()
        along = pose_bone(rig, f'{FRONT}Foot').head - pose_bone(rig, f'{REAR}Foot').head
        self.along = (along - self.up * along.dot(self.up)).normalized()
        self.toe = self.along.cross(self.up)

    def vector(self, coordinates):
        along, toe, up = coordinates
        return self.along * along + self.toe * toe + self.up * up

    def coordinates(self, vector):
        return Vector((vector.dot(self.along), vector.dot(self.toe), vector.dot(self.up)))


def key_rotation(bone, frame):
    path = 'rotation_quaternion' if bone.rotation_mode == 'QUATERNION' else 'rotation_euler'
    bone.keyframe_insert(path, frame=frame)


def turn(bone, rotation, frame):
    matrix = bone.matrix.copy()
    head = matrix.translation.copy()
    turned = rotation.to_matrix().to_4x4() @ matrix
    turned.translation = head
    bone.matrix = turned
    bpy.context.view_layer.update()
    key_rotation(bone, frame)


def point_bone(bone, direction, frame):
    turn(bone, (bone.tail - bone.head).rotation_difference(direction), frame)


def signed_angle(start, end, axis):
    return math.atan2(start.cross(end).dot(axis), start.dot(end))


def square_shoulders(rig, board, frame):
    line = pose_bone(rig, f'{FRONT}Arm').head - pose_bone(rig, f'{REAR}Arm').head
    line -= board.up * line.dot(board.up)
    twist = signed_angle(line, board.along, board.up) * (1 - KEEP_TWIST)
    turn(pose_bone(rig, f'{FRONT}Shoulder').parent, Quaternion(board.up, twist), frame)


def chest_forward(rig, board):
    line = pose_bone(rig, f'{FRONT}Arm').head - pose_bone(rig, f'{REAR}Arm').head
    line -= board.up * line.dot(board.up)
    forward = board.up.cross(line).normalized()
    return forward if forward.dot(face(rig)) > 0 else -forward


def gaze(rig, board):
    heading = Quaternion(board.up, -HEAD_TOWARD_TOE) @ board.along
    chest = chest_forward(rig, board)
    turn = signed_angle(chest, heading, board.up)
    limited = Quaternion(board.up, max(-HEAD_TURN_LIMIT, min(HEAD_TURN_LIMIT, turn))) @ chest
    return limited * math.cos(HEAD_PITCH) + board.up * math.sin(HEAD_PITCH)


def face(rig):
    front = pose_bone(rig, 'headfront')
    return front.tail - front.head


def aim_head(rig, board, frame):
    target = gaze(rig, board)
    neck = pose_bone(rig, 'Neck')
    turn(neck, Quaternion().slerp(face(rig).rotation_difference(target), NECK_SHARE), frame)
    turn(pose_bone(rig, 'Head'), face(rig).rotation_difference(target), frame)


def two_bone(start, target, lengths, hint):
    upper, lower = lengths
    offset = target - start
    distance = min(offset.length, (upper + lower) * 0.999)
    along = offset.normalized()
    cosine = (upper ** 2 + distance ** 2 - lower ** 2) / (2 * upper * distance)
    opening = math.acos(max(-1.0, min(1.0, cosine)))
    bend = (hint - along * hint.dot(along)).normalized()
    first = along * math.cos(opening) + bend * math.sin(opening)
    elbow = start + first * upper
    return first, (start + along * distance - elbow).normalized()


def hand_offsets(rig, action, side):
    offsets = {}
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        board = BoardFrame(rig)
        offset = pose_bone(rig, f'{side}Hand').head - pose_bone(rig, f'{side}Arm').head
        offsets[frame] = board.coordinates(offset)
    mean = sum(offsets.values(), Vector()) / len(offsets)
    return {frame: offset - mean for frame, offset in offsets.items()}


def arm_direction(side, lean):
    along, toe, up = ARM_DIRECTIONS[side]
    lead, counter, lift = COUNTERBALANCE[side]
    leaning = abs(lean)
    return along + lead * leaning, toe - counter * lean, up + lift * leaning


def relax_arm(rig, board, side, motion, frame, lean):
    arm = pose_bone(rig, f'{side}Arm')
    forearm = pose_bone(rig, f'{side}ForeArm')
    lengths = (arm.length, forearm.length)
    direction = board.vector(arm_direction(side, lean)).normalized()
    target = arm.head + direction * sum(lengths) * ARM_REACH + board.vector(motion * KEEP_ARM_MOTION)
    upper, lower = two_bone(arm.head, target, lengths, board.vector(ELBOW_HINT))
    point_bone(arm, upper, frame)
    point_bone(forearm, lower, frame)


def ride_posture(rig, action, lean=0):
    use_action(rig, action)
    motion = {side: hand_offsets(rig, action, side) for side in (FRONT, REAR)}
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        board = BoardFrame(rig)
        square_shoulders(rig, board, frame)
        aim_head(rig, board, frame)
        for side in (FRONT, REAR):
            relax_arm(rig, board, side, motion[side][frame], frame, lean)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
