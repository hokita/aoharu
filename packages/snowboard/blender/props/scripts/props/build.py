import bpy

from props.kicker import build_kicker
from props.larch import FAR as LARCH_FAR
from props.larch import NEAR as LARCH_NEAR
from props.larch import build_larch
from props.mountains import FAR as RANGE_FAR
from props.mountains import NEAR as RANGE_NEAR
from props.mountains import build_range
from props.net import build_net
from props.pole import build_pole
from props.rails import build_box, build_rail
from props.rock import build_rock
from props.spruce import FAR, NEAR, build_spruce

BUILDERS = {
    'spruce': lambda: build_spruce(NEAR),
    'spruce_far': lambda: build_spruce(FAR),
    'kicker': build_kicker,
    'net': build_net,
    'pole': build_pole,
    'larch': lambda: build_larch(LARCH_NEAR),
    'larch_far': lambda: build_larch(LARCH_FAR),
    'rock': build_rock,
    'box': build_box,
    'rail': build_rail,
}
BACKDROP_BUILDERS = {
    'range_near': lambda: build_range(RANGE_NEAR),
    'range_far': lambda: build_range(RANGE_FAR),
}
PROP_NAMES = list(BUILDERS)
BACKDROP_NAMES = list(BACKDROP_BUILDERS)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build_props():
    return [build() for build in BUILDERS.values()]


def build_backdrop():
    return [build() for build in BACKDROP_BUILDERS.values()]
