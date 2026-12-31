import numpy as np

HAIR_MASK = '_HAIR'


def mark_hair(obj, faces):
    mask = np.zeros(len(obj.data.vertices), np.float32)
    for index in faces:
        mask[list(obj.data.polygons[index].vertices)] = 1.0
    attribute = obj.data.attributes.get(HAIR_MASK) or obj.data.attributes.new(HAIR_MASK, 'FLOAT', 'POINT')
    attribute.data.foreach_set('value', mask)


def hair_mask(obj):
    attribute = obj.data.attributes[HAIR_MASK]
    mask = np.zeros(len(obj.data.vertices), np.float32)
    attribute.data.foreach_get('value', mask)
    return mask
