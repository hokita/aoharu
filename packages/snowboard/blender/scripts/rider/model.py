import bpy

from . import board, clothes, head
from .face import build_face_image
from .materials import create_palette, textured
from .pose import key_stance
from .rig import bind, build_armature


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build_rider():
    create_palette()
    textured('face', build_face_image())
    parts = [*head.build(), *clothes.build()]
    for obj in parts:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    parts.append(board.build())
    rig = build_armature()
    body = bind(parts, rig)
    key_stance(rig)
    return rig, body
