import functools

import numpy as np

from rider.model import reset_scene
from rider.rig import anatomy_joints
from trellis_rider.fixture import build_fixture


@functools.cache
def fixture():
    reset_scene()
    obj, placement = build_fixture()
    points = np.array([v.co for v in obj.data.vertices])
    joints = {name: np.array(placement @ point) for name, point in anatomy_joints().items()}
    return points, joints


def turned(points, degrees):
    angle = np.radians(degrees)
    c, s = np.cos(angle), np.sin(angle)
    return points @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]).T
