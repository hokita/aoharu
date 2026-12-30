import bpy

from props.kicker import build_kicker
from props.net import build_net
from props.pole import build_pole
from props.spruce import FAR, NEAR, build_spruce

BUILDERS = {
    'spruce': lambda: build_spruce(NEAR),
    'spruce_far': lambda: build_spruce(FAR),
    'kicker': build_kicker,
    'net': build_net,
    'pole': build_pole,
}
PROP_NAMES = list(BUILDERS)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build_props():
    return [build() for build in BUILDERS.values()]
