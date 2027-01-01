import pathlib

import bpy
import numpy as np

from .face_region import FRONT, LANDMARKS
from .face_transfer import nearest_colours
from .uv import base_colour_image

GOAL_SHEET = pathlib.Path(__file__).resolve().parents[2] / 'reference' / 'face-sheet-v2.jpg'
GOAL_TILE = 315
GOAL_LANDMARKS = {'right_eye': (133, 175), 'left_eye': (210, 174), 'mouth': (172, 246)}
GOAL_BLUR = 3
FACING = (0.35, 0.75)
SKIN_RED = (0.02, 0.045)
SKIN_LIGHT = (0.42, 0.55)
GOAL_RED = (0.03, 0.05)
GOAL_LIGHT = (0.22, 0.35)
SOURCE_LIP_RED = (0.15, 0.165)
LIP_RED = (0.13, 0.17)
WARMTH = np.array([0.009, 0.027])
CHROMA_GAIN = 1.6
LIT_LIGHT = (0.78, 0.9)
LIT_GAIN = 0.7
BLUSH = np.array([-0.003, 0.012])
CHEEK_DROP = 0.45
CHEEK_OUT = 0.008
CHEEK_CORE = 0.012
CHEEK_REACH = 0.03
TO_YCC = np.array([[0.299, 0.587, 0.114], [-0.1687, -0.3313, 0.5], [0.5, -0.4187, -0.0813]])
TO_RGB = np.linalg.inv(TO_YCC)


def ycc(rgb):
    return rgb @ TO_YCC.T


def smoothstep(edges, value):
    low, high = edges
    t = np.clip((value - low) / (high - low), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def cheek_weight(points, landmarks=LANDMARKS):
    eyes_z = (landmarks['right_eye'][2] + landmarks['left_eye'][2]) / 2
    drop = CHEEK_DROP * (eyes_z - landmarks['mouth'][2])
    weight = np.zeros(len(points))
    for name, outward in (('right_eye', -1), ('left_eye', 1)):
        centre = np.array([landmarks[name][0] + outward * CHEEK_OUT, eyes_z - drop])
        distance = np.linalg.norm(points[:, [0, 2]] - centre, axis=1)
        weight = np.maximum(weight, 1 - smoothstep((CHEEK_CORE, CHEEK_REACH), distance))
    return weight


def toned(source, goal, goal_weight, blush=None):
    s, g = ycc(source), ycc(goal)
    skin = smoothstep(SKIN_RED, s[:, 2]) * smoothstep(SKIN_LIGHT, s[:, 0]) * (1 - smoothstep(SOURCE_LIP_RED, s[:, 2]))
    weight = goal_weight * smoothstep(GOAL_RED, g[:, 2]) * smoothstep(GOAL_LIGHT, g[:, 0])
    chroma = (s[:, 1:] + WARMTH) * (1 - weight[:, None]) + g[:, 1:] * weight[:, None]
    lip = smoothstep(LIP_RED, chroma[:, 1])
    gain = (CHROMA_GAIN + LIT_GAIN * smoothstep(LIT_LIGHT, s[:, 0])) * (1 - lip) + lip
    cheeks = np.zeros(len(s)) if blush is None else blush
    out = s.copy()
    out[:, 1:] = s[:, 1:] + (chroma * gain[:, None] + BLUSH * (cheeks * (1 - lip))[:, None] - s[:, 1:]) * skin[:, None]
    return np.clip(out @ TO_RGB.T, 0.0, 1.0).astype(np.float32)


def goal_affine(landmarks, pixels):
    source = np.array([[x, z, 1.0] for x, _, z in landmarks])
    return np.linalg.solve(source, np.array(pixels, float)).T


def blurred(pixels, radius):
    padded = np.pad(pixels, ((radius, radius), (radius, radius), (0, 0)), mode='edge')
    total = np.zeros_like(pixels)
    for dy in range(2 * radius + 1):
        for dx in range(2 * radius + 1):
            total += padded[dy:dy + pixels.shape[0], dx:dx + pixels.shape[1]]
    return total / (2 * radius + 1) ** 2


def goal_front(path=GOAL_SHEET):
    image = bpy.data.images.load(str(path))
    width, height = image.size
    pixels = np.array(image.pixels[:], np.float32).reshape(height, width, 4)[::-1, :GOAL_TILE, :3]
    bpy.data.images.remove(image)
    return blurred(pixels, GOAL_BLUR)


def triangle_texels(corners, size):
    points = corners[:, :2] * size
    low = np.floor(points.min(axis=0)).astype(int).clip(0, size - 1)
    high = np.ceil(points.max(axis=0)).astype(int).clip(0, size - 1)
    xs, ys = np.meshgrid(np.arange(low[0], high[0] + 1), np.arange(low[1], high[1] + 1))
    a, b, c = points
    denominator = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(denominator) < 1e-12:
        return None
    px, py = xs + 0.5, ys + 0.5
    wa = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / denominator
    wb = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / denominator
    weights = np.stack([wa, wb, 1 - wa - wb], -1)
    inside = (weights >= -1e-6).all(-1)
    return ys[inside], xs[inside], weights[inside]


def texel_surface(obj, faces, size):
    points = np.zeros((size, size, 3), np.float32)
    normals = np.zeros((size, size, 3), np.float32)
    covered = np.zeros((size, size), bool)
    mesh = obj.data
    uv = mesh.uv_layers.active.data
    corner_normals = mesh.corner_normals
    world = np.array(obj.matrix_world)
    turn = np.array(obj.matrix_world.to_3x3().inverted().transposed())
    for index in faces:
        loops = list(mesh.polygons[index].loop_indices)
        for k in range(1, len(loops) - 1):
            trio = [loops[0], loops[k], loops[k + 1]]
            found = triangle_texels(np.array([uv[i].uv[:] for i in trio]), size)
            if found is None:
                continue
            ys, xs, weights = found
            spots = np.array([(world @ np.array([*mesh.vertices[mesh.loops[i].vertex_index].co, 1.0]))[:3] for i in trio])
            bends = np.array([turn @ np.array(corner_normals[i].vector) for i in trio])
            points[ys, xs] = weights @ spots
            bent = weights @ bends
            normals[ys, xs] = bent / np.linalg.norm(bent, axis=1, keepdims=True)
            covered[ys, xs] = True
    return points, normals, covered


def goal_samples(goal, affine, points):
    spots = np.column_stack([points[:, 0], points[:, 2], np.ones(len(points))]) @ affine.T
    height, width = goal.shape[:2]
    inside = (spots[:, 0] >= 0) & (spots[:, 0] < width) & (spots[:, 1] >= 0) & (spots[:, 1] < height)
    cols = spots[:, 0].clip(0, width - 1).astype(int)
    rows = spots[:, 1].clip(0, height - 1).astype(int)
    return goal[rows, cols], inside


def tone_face(obj, faces, source, goal_path=GOAL_SHEET):
    image = base_colour_image(obj)
    size = image.size[0]
    pixels = np.array(image.pixels[:], np.float32).reshape(size, size, 4)
    points, normals, covered = texel_surface(obj, faces, size)
    goal = goal_front(goal_path)
    affine = goal_affine([LANDMARKS[name] for name in GOAL_LANDMARKS], list(GOAL_LANDMARKS.values()))
    samples, inside = goal_samples(goal, affine, points[covered])
    weight = smoothstep(FACING, normals[covered] @ FRONT) * inside
    pixels[covered, :3] = toned(nearest_colours(source, points[covered]), samples, weight, cheek_weight(points[covered]))
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    return int(covered.sum())
