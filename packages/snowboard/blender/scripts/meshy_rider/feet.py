import bpy

SIDES = ('Left', 'Right')
LEG_CHAIN = 2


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


def pin_feet(rig, action, width):
    use_action(rig, action)
    targets = key_targets(rig, action, width)
    add_ik(rig, targets)
    bake_legs(rig, action)
    for target in targets.values():
        bpy.data.objects.remove(target, do_unlink=True)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
