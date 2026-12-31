import numpy as np

from .hair_tone import fade_blend, fade_heights

HAIR_MASK = '_HAIR'
LIFT_START_ABOVE_MOUTH = 0.12
LIFT_END_BELOW_MOUTH = 0.76


def lift_heights():
    return fade_heights(above_mouth=LIFT_START_ABOVE_MOUTH, below_mouth=LIFT_END_BELOW_MOUTH)


def mark_hair(obj, faces):
    hair = np.zeros(len(obj.data.vertices), bool)
    for index in faces:
        hair[list(obj.data.polygons[index].vertices)] = True
    heights = np.array([(obj.matrix_world @ vert.co).z for vert in obj.data.vertices])
    mask = np.where(hair, 1.0 - fade_blend(heights, lift_heights()), 0.0).astype(np.float32)
    attribute = obj.data.attributes.get(HAIR_MASK) or obj.data.attributes.new(HAIR_MASK, 'FLOAT', 'POINT')
    attribute.data.foreach_set('value', mask)


def hair_mask(obj):
    attribute = obj.data.attributes[HAIR_MASK]
    mask = np.zeros(len(obj.data.vertices), np.float32)
    attribute.data.foreach_get('value', mask)
    return mask
