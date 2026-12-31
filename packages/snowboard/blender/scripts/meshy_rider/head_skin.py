import numpy as np


def bone_ending(rig, name):
    return next(bone for bone in rig.data.bones if bone.name.endswith(name))


def joint_height(rig, bone):
    return (rig.matrix_world @ bone.head_local).z


def below_head_joint(rig, part, vertices):
    top = joint_height(rig, bone_ending(rig, 'Head'))
    return {i for i in vertices if (part.matrix_world @ part.data.vertices[i].co).z < top}


def head_share(heights, neck_base, head_base):
    t = np.clip((heights - neck_base) / (head_base - neck_base), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def rigid_head(rig, part, blended=None):
    head, neck = bone_ending(rig, 'Head'), bone_ending(rig, 'Neck')
    heights = np.array([(part.matrix_world @ vert.co).z for vert in part.data.vertices])
    share = head_share(heights, joint_height(rig, neck), joint_height(rig, head))
    if blended is not None:
        share[[i for i in range(len(share)) if i not in blended]] = 1.0
    part.vertex_groups.clear()
    head_group = part.vertex_groups.new(name=head.name)
    neck_group = part.vertex_groups.new(name=neck.name)
    for index, weight in enumerate(share):
        if weight > 0:
            head_group.add([index], float(weight), 'REPLACE')
        if weight < 1:
            neck_group.add([index], float(1 - weight), 'REPLACE')
