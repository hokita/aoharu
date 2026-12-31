import bpy
import numpy as np
from mathutils import Matrix

from .mesh import decimate
from .source_mesh import merge_seams
from .uv import base_colour_image

SKIN_MIN_RED = 0.6
SKIN_MIN_GREEN_SHARE = 0.65
SKIN_WARMTH = (0.1, 0.5)


def similarity(source, target):
    source_mean, target_mean = source.mean(0), target.mean(0)
    centred_source, centred_target = source - source_mean, target - target_mean
    u, spread, vt = np.linalg.svd(centred_target.T @ centred_source)
    sign = np.diag([1.0, 1.0, np.sign(np.linalg.det(u @ vt))])
    turn = u @ sign @ vt
    scale = (spread * np.diag(sign)).sum() / (centred_source ** 2).sum()
    matrix = np.eye(4)
    matrix[:3, :3] = scale * turn
    matrix[:3, 3] = target_mean - scale * turn @ source_mean
    return matrix


def skin_by_colour(colours):
    red, green, blue = colours[:, 0], colours[:, 1], colours[:, 2]
    warmth = red - blue
    return (red > SKIN_MIN_RED) & (green / np.maximum(red, 1e-6) > SKIN_MIN_GREEN_SHARE) & (warmth > SKIN_WARMTH[0]) & (warmth < SKIN_WARMTH[1]) & (green > blue)


def face_colours(obj):
    image = base_colour_image(obj)
    width, height = image.size
    pixels = np.array(image.pixels[:], np.float32).reshape(height, width, -1)[..., :3]
    uv = np.zeros(len(obj.data.loops) * 2, np.float32)
    obj.data.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    starts = np.zeros(len(obj.data.polygons), int)
    counts = np.zeros(len(obj.data.polygons), int)
    obj.data.polygons.foreach_get('loop_start', starts)
    obj.data.polygons.foreach_get('loop_total', counts)
    sums = np.add.reduceat(uv, starts) if len(starts) else np.zeros((0, 2))
    centres = sums / counts[:, None]
    columns = np.clip((centres[:, 0] % 1.0 * width).astype(int), 0, width - 1)
    rows = np.clip((centres[:, 1] % 1.0 * height).astype(int), 0, height - 1)
    return pixels[rows, columns]


GENERATED_LANDMARKS = {
    'right_eye': (-0.1623, -0.5141, 0.1765),
    'left_eye': (0.1847, -0.5151, 0.1765),
    'mouth': (0.0147, -0.5842, -0.1634),
}
SOURCE_TRIANGLES = 400_000


def fit_head(head, landmarks):
    fit = similarity(np.array(list(GENERATED_LANDMARKS.values())), np.array([landmarks[name] for name in GENERATED_LANDMARKS]))
    head.data.transform(Matrix(fit.tolist()))
    head.data.update()
    bpy.context.view_layer.update()


def prepare_head(head, landmarks):
    merge_seams(head)
    decimate(head, SOURCE_TRIANGLES)
    fit_head(head, landmarks)


def import_generated_head(path, landmarks):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    imported = [obj for obj in bpy.data.objects if obj not in before]
    head = next(obj for obj in imported if obj.type == 'MESH')
    world = head.matrix_world.copy()
    head.parent = None
    head.data.transform(world)
    head.matrix_world.identity()
    for obj in imported:
        if obj is not head:
            bpy.data.objects.remove(obj)
    prepare_head(head, landmarks)
    head.name = 'head_source'
    return head
