import bpy


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
