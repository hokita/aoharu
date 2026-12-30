import bpy

CLIP_FPS = 30


def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path), disable_bone_shape=True)
    return [obj for obj in bpy.data.objects if obj not in before]


def remove_objects(objects):
    for obj in objects:
        bpy.data.objects.remove(obj, do_unlink=True)


def snap_keys(action):
    for curve in action.layers[0].strips[0].channelbags[0].fcurves:
        for key in curve.keyframe_points:
            shift = round(key.co.x) - key.co.x
            key.co.x += shift
            key.handle_left.x += shift
            key.handle_right.x += shift
        curve.update()


def add_clip(rig, name, action):
    action.name = name
    action.use_fake_user = True
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, int(action.frame_range[0]), action)
    strip.action_slot = action.slots[0]


def merge_clips(rig_glb, clips):
    bpy.context.scene.render.fps = CLIP_FPS
    base = import_glb(rig_glb)
    rig = next(obj for obj in base if obj.type == 'ARMATURE')
    rig.animation_data_create()
    for name, path in clips.items():
        before = set(bpy.data.actions)
        remove_objects(import_glb(path))
        imported = [action for action in bpy.data.actions if action not in before]
        if len(imported) != 1:
            raise RuntimeError(f'{path} should hold one animation, found {len(imported)}')
        snap_keys(imported[0])
        add_clip(rig, name, imported[0])
    rig.animation_data.action = None
    bpy.data.orphans_purge(do_recursive=True)
    return rig
