import numpy as np

from .face_region import LANDMARKS

NECK_MARK = '_NECK'
CHIN_DROP = 0.02
NECK_BEHIND_MOUTH = 0.11
FILLER_RADIUS = 0.13
OLD_TIPS = ('tips', 'crown_tips')


def neck_centre(landmarks=LANDMARKS):
    x, y, _ = landmarks['mouth']
    return np.array([x, y + NECK_BEHIND_MOUTH])


def filler_faces(face, regions, centres, landmarks=LANDMARKS):
    below_chin = centres[:, 2] < landmarks['mouth'][2] - CHIN_DROP
    inside_collar = np.linalg.norm(centres[:, :2] - neck_centre(landmarks), axis=1) < FILLER_RADIUS
    old_tips = np.array([region in OLD_TIPS for region in regions])
    return ~face & ~old_tips & below_chin & inside_collar


def mark_neck(obj, faces):
    marked = np.zeros(len(obj.data.vertices), np.float32)
    for index in faces:
        marked[list(obj.data.polygons[index].vertices)] = 1.0
    attribute = obj.data.attributes.get(NECK_MARK) or obj.data.attributes.new(NECK_MARK, 'FLOAT', 'POINT')
    attribute.data.foreach_set('value', marked)


def neck_marked(obj):
    attribute = obj.data.attributes.get(NECK_MARK)
    if attribute is None:
        return set()
    marked = np.zeros(len(obj.data.vertices), np.float32)
    attribute.data.foreach_get('value', marked)
    return set(np.flatnonzero(marked > 0.5).tolist())


def drop_neck_mark(obj):
    attribute = obj.data.attributes.get(NECK_MARK)
    if attribute is not None:
        obj.data.attributes.remove(attribute)
