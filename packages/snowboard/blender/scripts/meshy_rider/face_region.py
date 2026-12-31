import numpy as np
from mathutils.bvhtree import BVHTree

from .garments import face_centres

CLOSE_RINGS = 16
LANDMARK_REACH = 0.022
FRONT = np.array([0.0, -1.0, 0.0])
FACING_FRONT = 0.2
LANDMARKS = {
    'right_eye': (-0.0294, -0.102, 1.5195),
    'left_eye': (0.0321, -0.1024, 1.5204),
    'mouth': (-0.0022, -0.1122, 1.4634),
}


def adjacency(neighbours):
    sources = np.concatenate([np.array(around, int) for around in neighbours])
    owners = np.repeat(np.arange(len(neighbours)), [len(around) for around in neighbours])
    return owners, sources


def grow(mask, links):
    owners, sources = links
    grown = mask.copy()
    grown[owners[mask[sources]]] = True
    return grown


def closed(mask, neighbours, rings):
    links = adjacency(neighbours)
    result = mask.copy()
    for _ in range(rings):
        result = grow(result, links)
    for _ in range(rings):
        result = ~grow(~result, links)
    return result | mask


def near_landmarks(centres, normals, landmarks, reach):
    facing = normals @ FRONT > FACING_FRONT
    near = np.zeros(len(centres), bool)
    for point in landmarks:
        near |= np.linalg.norm(centres - np.array(point), axis=1) < reach
    return near & facing


def face_region(skin, neighbours, centres, normals, rings=CLOSE_RINGS, landmarks=LANDMARKS.values(), reach=LANDMARK_REACH):
    return closed(skin, neighbours, rings) | near_landmarks(centres, normals, landmarks, reach)


def face_normals(obj):
    turn = obj.matrix_world.to_3x3()
    return np.array([(turn @ p.normal).normalized()[:] for p in obj.data.polygons])


def transferred_region(source, region, target):
    points = [source.matrix_world @ v.co for v in source.data.vertices]
    tree = BVHTree.FromPolygons(points, [tuple(p.vertices) for p in source.data.polygons])
    return np.array([region[tree.find_nearest(centre)[2]] for centre in face_centres(target)])
