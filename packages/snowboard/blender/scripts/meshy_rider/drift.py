import bpy
from mathutils import Vector

from .feet import frames, pose_bone, use_action


def remove_drift(rig, action):
    use_action(rig, action)
    hips = pose_bone(rig, 'Hips')
    to_local = (rig.matrix_world @ hips.bone.matrix_local).to_3x3().inverted()
    corrected = []
    start = None
    for frame in frames(action):
        bpy.context.scene.frame_set(frame)
        point = rig.matrix_world @ hips.head
        start = start or point.copy()
        drift = Vector((point.x - start.x, point.y - start.y, 0.0))
        corrected.append((frame, hips.location - to_local @ drift))
    for frame, location in corrected:
        hips.location = location
        hips.keyframe_insert('location', frame=frame)
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
