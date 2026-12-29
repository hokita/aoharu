import bpy
from mathutils import Vector

from . import anatomy as A

SIDES = {1: 'L', -1: 'R'}


def anatomy_joints():
    joints = {
        'hips': Vector((0, 0, 0.86)), 'spine': Vector((0, 0, 1.0)), 'chest': Vector((0, 0, 1.14)), 'chest_top': Vector((0, 0, 1.33)),
        'neck': Vector((0, 0.01, 1.33)), 'head': Vector((0, 0.01, 1.405)), 'crown': Vector((0, 0.01, 1.68)),
    }
    for side, suffix in SIDES.items():
        m = lambda p, s=side: A.mirrored(p, s)
        joints.update({
            f'collar.{suffix}': m((0.03, 0.0, 1.27)), f'shoulder.{suffix}': m(A.SHOULDER),
            f'elbow.{suffix}': m(A.ELBOW), f'wrist.{suffix}': m(A.WRIST),
            f'hand_tip.{suffix}': m(A.HAND + (A.HAND - A.WRIST)),
            f'hip.{suffix}': m(A.HIP_JOINT), f'knee.{suffix}': m(A.KNEE_JOINT),
            f'ankle.{suffix}': m(A.ANKLE_JOINT), f'toe.{suffix}': m(A.TOE),
        })
    return joints


def bone_layout(joints=None):
    j = {name: tuple(point) for name, point in (joints or anatomy_joints()).items()}
    bones = [
        ('root', (0, 0, 0), (0, 0, 0.12), None),
        ('hips', j['hips'], j['spine'], 'root'),
        ('spine', j['spine'], j['chest'], 'hips'),
        ('chest', j['chest'], j['chest_top'], 'spine'),
        ('neck', j['neck'], j['head'], 'chest'),
        ('head', j['head'], j['crown'], 'neck'),
    ]
    for suffix in SIDES.values():
        bones += [
            (f'shoulder.{suffix}', j[f'collar.{suffix}'], j[f'shoulder.{suffix}'], 'chest'),
            (f'upper_arm.{suffix}', j[f'shoulder.{suffix}'], j[f'elbow.{suffix}'], f'shoulder.{suffix}'),
            (f'forearm.{suffix}', j[f'elbow.{suffix}'], j[f'wrist.{suffix}'], f'upper_arm.{suffix}'),
            (f'hand.{suffix}', j[f'wrist.{suffix}'], j[f'hand_tip.{suffix}'], f'forearm.{suffix}'),
            (f'thigh.{suffix}', j[f'hip.{suffix}'], j[f'knee.{suffix}'], 'hips'),
            (f'shin.{suffix}', j[f'knee.{suffix}'], j[f'ankle.{suffix}'], f'thigh.{suffix}'),
            (f'foot.{suffix}', j[f'ankle.{suffix}'], j[f'toe.{suffix}'], f'shin.{suffix}'),
        ]
    return bones


def build_armature(joints=None):
    data = bpy.data.armatures.new('rig')
    rig = bpy.data.objects.new('rig', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, head, tail, parent in bone_layout(joints):
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = Vector(head), Vector(tail)
        bone.align_roll(Vector((0, -1, 0)) if abs(bone.vector.normalized().y) < 0.9
                        else Vector((0, 0, 1)))
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def side_of(name):
    if name.endswith('_1'):
        return 'L'
    if name.endswith('_-1'):
        return 'R'
    return None


def influences(name):
    side = side_of(name)
    limbs = {
        'sleeve': ['chest', 'shoulder', 'upper_arm', 'forearm', 'hand'],
        'cuff': ['forearm', 'hand'],
        'mitten': ['hand'],
        'thumb': ['hand'],
        'leg': ['hips', 'thigh', 'shin'],
        'ankle_strap': ['shin'],
        'cargo': ['thigh'],
        'thigh_zip': ['thigh'],
        'boot_shaft': ['shin', 'foot'],
        'boot_strap': ['shin'],
        'boot_foot': ['foot'],
        'boot_sole': ['foot'],
        'toe_strap': ['foot'],
    }
    for prefix, bones in limbs.items():
        if name.startswith(prefix + '_'):
            return [b if b in ('chest', 'hips') else f'{b}.{side}' for b in bones]
    if name == 'jacket' or name.startswith(('zip_', 'chest_zip', 'pocket', 'flap')):
        return ['hips', 'spine', 'chest', 'neck', 'shoulder.L', 'shoulder.R']
    if name == 'hood':
        return ['chest', 'neck']
    if name == 'pelvis':
        return ['hips']
    if name == 'neck':
        return ['neck', 'head']
    if name == 'board':
        return ['root']
    return ['head']


def segment_distance(point, head, tail):
    axis = tail - head
    t = max(0.0, min(1.0, (point - head).dot(axis) / axis.length_squared))
    return (point - (head + axis * t)).length


def weigh(obj, rig, bone_names):
    bones = {b.name: (b.head_local, b.tail_local) for b in rig.data.bones}
    groups = {name: obj.vertex_groups.new(name=name) for name in bone_names}
    for v in obj.data.vertices:
        scores = sorted(
            ((1.0 / (segment_distance(v.co, *bones[n]) + 0.012) ** 4, n) for n in bone_names),
            reverse=True)[:3]
        total = sum(s for s, _ in scores)
        for score, name in scores:
            groups[name].add([v.index], score / total, 'REPLACE')


def bind(parts, rig):
    for obj in parts:
        weigh(obj, rig, influences(obj.name))
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    body.name = 'rider'
    body.data.name = 'rider'
    body.parent = rig
    body.modifiers.new('rig', 'ARMATURE').object = rig
    return body
