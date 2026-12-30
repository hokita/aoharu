import math
from dataclasses import dataclass

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

FRONT, REAR = 'Left', 'Right'
SIDES = (FRONT, REAR)
LEG_CHAIN = 2
KNEE_BEND = math.radians(105)
CARVE_KNEE = math.radians(92)
HIP_SOFTNESS = 0.03
KNEE_SEED = math.radians(5)
ABSORB_DEPTH = 0.14
ABSORB_SPAN = 0.6
UPRIGHT_SHARE = 0.25
HEEL_EDGE = (0.0, -1.0)
TAIL = (-1.0, 0.0)
NOSE = (1.0, 0.0)


@dataclass(frozen=True)
class Lean:
    toward: tuple
    angle: float


def pose_bone(rig, name):
    return next(bone for bone in rig.pose.bones if bone.name.endswith(name))


def frames(action):
    start, end = action.frame_range
    return range(int(start), int(end) + 1)


def use_action(rig, action):
    rig.animation_data.use_nla = False
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]


def foot_positions(rig):
    return [rig.matrix_world @ pose_bone(rig, f'{side}Foot').head for side in SIDES]


def foot_spread(rig, action):
    use_action(rig, action)
    spread = []
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        left, right = foot_positions(rig)
        spread.append((left - right).length)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
    return spread


def pinned_targets(left, right, width):
    middle = (left + right) / 2
    half = (left - right).normalized() * width / 2
    return middle + half, middle - half


def key_targets(rig, action, width):
    targets = {side: bpy.data.objects.new(f'pin.{side}', None) for side in SIDES}
    for target in targets.values():
        bpy.context.scene.collection.objects.link(target)
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        for side, point in zip(SIDES, pinned_targets(*foot_positions(rig), width)):
            targets[side].location = point
            targets[side].keyframe_insert('location', frame=frame)
    return targets


def add_ik(rig, targets):
    for side, target in targets.items():
        constraint = pose_bone(rig, f'{side}Leg').constraints.new('IK')
        constraint.target = target
        constraint.chain_count = LEG_CHAIN


def bake_legs(rig, action):
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='POSE')
    for bone in rig.pose.bones:
        bone.select = any(bone.name.endswith(f'{side}{part}') for side in SIDES for part in ('UpLeg', 'Leg'))
    span = frames(action)
    bpy.ops.nla.bake(
        frame_start=span.start,
        frame_end=span.stop - 1,
        only_selected=True,
        visual_keying=True,
        clear_constraints=True,
        use_current_action=True,
        bake_types={'POSE'},
    )
    bpy.ops.object.mode_set(mode='OBJECT')


def joint(rig, name):
    return pose_bone(rig, name).bone.head_local


def riding_hip_height(rig, width, knee):
    thigh = (joint(rig, f'{FRONT}Leg') - joint(rig, f'{FRONT}UpLeg')).length
    shin = (joint(rig, f'{FRONT}Foot') - joint(rig, f'{FRONT}Leg')).length
    reach = math.sqrt(thigh ** 2 + shin ** 2 - 2 * thigh * shin * math.cos(knee))
    hip_width = (joint(rig, f'{FRONT}UpLeg') - joint(rig, f'{REAR}UpLeg')).length
    offset = max(0.0, width - hip_width) / 2
    hips_above_joints = joint(rig, 'Hips').z - joint(rig, f'{FRONT}UpLeg').z
    return math.sqrt(max(reach ** 2 - offset ** 2, 0.0)) + hips_above_joints


def smooth_min(value, ceiling, softness):
    return -softness * math.log(math.exp(-value / softness) + math.exp(-ceiling / softness))


def smooth_max(value, floor, softness):
    return -smooth_min(-value, -floor, softness)


def steady_range(rig, width):
    ceiling = riding_hip_height(rig, width, KNEE_BEND)
    return lambda progress: (-math.inf, ceiling)


def carve_range(rig, width):
    ceiling = riding_hip_height(rig, width, KNEE_BEND)
    floor = riding_hip_height(rig, width, CARVE_KNEE)
    return lambda progress: (floor, ceiling)


def landing_range(rig, width):
    ceiling = riding_hip_height(rig, width, KNEE_BEND)

    def hip_range(progress):
        phase = min(progress / ABSORB_SPAN, 1.0)
        return -math.inf, ceiling - ABSORB_DEPTH * math.sin(math.pi * phase)
    return hip_range


def settle_hips(rig, action, hip_range):
    hips = pose_bone(rig, 'Hips')
    to_local = (rig.matrix_world @ hips.bone.matrix_local).to_3x3().inverted()
    settled = []
    span = frames(action)
    for frame in span:
        bpy.context.scene.frame_set(frame)
        feet = sum((rig.matrix_world @ pose_bone(rig, f'{side}Foot').head for side in (FRONT, REAR)), Vector()) / 2
        height = (rig.matrix_world @ hips.head).z - feet.z
        progress = (frame - span.start) / max(len(span) - 1, 1)
        floor, ceiling = hip_range(progress)
        settled_height = smooth_min(height, ceiling, HIP_SOFTNESS)
        if floor > -math.inf:
            settled_height = smooth_max(settled_height, floor, HIP_SOFTNESS)
        drop = settled_height - height
        settled.append((frame, hips.location + to_local @ Vector((0.0, 0.0, drop))))
    for frame, location in settled:
        hips.location = location
        hips.keyframe_insert('location', frame=frame)


def seed_knees(rig, action):
    seed = Euler((KNEE_SEED, 0.0, 0.0)).to_quaternion()
    knees = [pose_bone(rig, f'{side}Leg') for side in SIDES]
    seeded = []
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        seeded.extend((frame, knee, knee.matrix_basis.to_quaternion() @ seed) for knee in knees)
    for frame, knee, rotation in seeded:
        if knee.rotation_mode == 'QUATERNION':
            knee.rotation_quaternion = rotation
            knee.keyframe_insert('rotation_quaternion', frame=frame)
        else:
            knee.rotation_euler = rotation.to_euler(knee.rotation_mode)
            knee.keyframe_insert('rotation_euler', frame=frame)


def key_pose(bone, matrix, frame):
    bone.matrix = matrix
    bpy.context.view_layer.update()
    bone.keyframe_insert('location', frame=frame)
    path = 'rotation_quaternion' if bone.rotation_mode == 'QUATERNION' else 'rotation_euler'
    bone.keyframe_insert(path, frame=frame)


def rolled(matrix, pivot, rotation):
    return Matrix.Translation(pivot) @ rotation.to_matrix().to_4x4() @ Matrix.Translation(-pivot) @ matrix


def lean_rotation(rig, targets, lean):
    to_rig = rig.matrix_world.inverted()
    front, back = (to_rig @ targets[side].matrix_world.translation for side in SIDES)
    up = (to_rig.to_3x3() @ Vector((0, 0, 1))).normalized()
    along = front - back
    along = (along - up * along.dot(up)).normalized()
    forward, sideways = lean.toward
    direction = along * forward + along.cross(up) * sideways
    return (front + back) / 2, Quaternion(up.cross(direction).normalized(), lean.angle)


def lean_hips(rig, action, targets, lean):
    hips = pose_bone(rig, 'Hips')
    spine = pose_bone(rig, 'Spine')
    leaned = []
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        pivot, rotation = lean_rotation(rig, targets, lean)
        moved_spine = rolled(spine.matrix, pivot, rotation)
        upright = Quaternion().slerp(rotation.inverted(), UPRIGHT_SHARE)
        leaned.append((frame, rolled(hips.matrix, pivot, rotation), rolled(moved_spine, moved_spine.translation.copy(), upright)))
    for frame, hips_matrix, spine_matrix in leaned:
        bpy.context.scene.frame_set(frame)
        key_pose(hips, hips_matrix, frame)
        key_pose(spine, spine_matrix, frame)


def pin_feet(rig, action, width, hip_range, lean=None):
    use_action(rig, action)
    targets = key_targets(rig, action, width)
    settle_hips(rig, action, hip_range)
    if lean:
        lean_hips(rig, action, targets, lean)
    seed_knees(rig, action)
    add_ik(rig, targets)
    bake_legs(rig, action)
    for target in targets.values():
        bpy.data.objects.remove(target, do_unlink=True)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
