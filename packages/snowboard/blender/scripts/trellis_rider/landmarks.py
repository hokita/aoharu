import numpy as np
from mathutils import Vector

from rider.rig import SIDES

SLAB = 0.012
GAP = 0.02
STEP = 0.01
TRACK_JUMP = 0.06
ANKLE_HEIGHT = 0.066
SHIN_HEIGHT = 0.12
TOE_HEIGHT = 0.033
FOOT_HEIGHT = 0.06
HIP_ABOVE_CROTCH = 0.04
HIP_HEIGHT_FLOOR = 0.5
SHOULDER_HEIGHT_FLOOR = 0.77
SHOULDER_HALF_WIDTH_FLOOR = 0.09
KNEE_ALONG_LEG = 0.493
SHOULDER_ABOVE_ARMPIT = 0.055
WRIST_ABOVE_HAND = 0.06
ELBOW_ALONG_ARM = 0.525
NECK_ALONG_HEAD = 0.2
HEAD_ALONG_HEAD = 0.34
SPINE_ALONG_TORSO = 0.298
CHEST_ALONG_TORSO = 0.596


def slab(points, z):
    return points[np.abs(points[:, 2] - z) < SLAB]


def runs(points):
    if len(points) == 0:
        return []
    ordered = points[np.argsort(points[:, 0])]
    breaks = np.where(np.diff(ordered[:, 0]) > GAP)[0] + 1
    return np.split(ordered, breaks)


def covers_middle(run):
    return run[0, 0] < 0 < run[-1, 0]


def centre(run, z):
    return np.array([run[:, 0].mean(), run[:, 1].mean(), z])


def side_runs(points, z, side):
    return [r for r in runs(slab(points, z)) if not covers_middle(r) and r[:, 0].mean() * side > 0]


def leg_point(points, z, side):
    legs = side_runs(points, z, side)
    return centre(min(legs, key=lambda r: abs(r[:, 0].mean())), z)


def crotch_height(points, height):
    for z in np.arange(0.15 * height, 0.65 * height, STEP):
        if any(covers_middle(r) for r in runs(slab(points, z))):
            return z
    raise ValueError('no crotch: the legs never join below 65% of her height')


def torso_run(points, z):
    return next(r for r in runs(slab(points, z)) if covers_middle(r))


def armpit_height(points, height, crotch):
    for z in np.arange(0.86 * height, crotch, -STEP):
        if all(side_runs(points, z, side) for side in SIDES):
            return z
    raise ValueError('no armpit: the arms never separate from the body')


def arm_track(points, armpit, side, torso_edge):
    track = []
    previous = None
    for z in np.arange(armpit, 0.0, -STEP):
        candidates = [r for r in side_runs(points, z, side) if abs(r[:, 0].mean()) > torso_edge]
        if previous is not None:
            candidates = [r for r in candidates if abs(r[:, 0].mean() - previous[0]) < TRACK_JUMP]
        if not candidates:
            break
        run = max(candidates, key=lambda r: abs(r[:, 0].mean())) if previous is None else \
            min(candidates, key=lambda r: abs(r[:, 0].mean() - previous[0]))
        previous = centre(run, z)
        track.append(previous)
    return np.array(track)


def track_at(track, z):
    return track[np.argmin(np.abs(track[:, 2] - z))].copy()


def column(points, z):
    return np.array([0.0, torso_run(points, z)[:, 1].mean(), z])


def hip_height(height, crotch):
    return max(crotch + HIP_ABOVE_CROTCH * height, HIP_HEIGHT_FLOOR * height)


def legs(points, height, crotch, side):
    ankle_z, hip_z = ANKLE_HEIGHT * height, hip_height(height, crotch)
    ankle = leg_point(points, ankle_z, side)
    ankle[1] = leg_point(points, SHIN_HEIGHT * height, side)[1]
    feet = points[(points[:, 2] < FOOT_HEIGHT * height) & (points[:, 0] * side > 0)]
    toe = np.array([ankle[0], feet[:, 1].min() + 2 * GAP, TOE_HEIGHT * height])
    hip = leg_point(points, crotch - HIP_ABOVE_CROTCH * height, side)
    hip[2] = hip_z
    knee = leg_point(points, ankle_z + KNEE_ALONG_LEG * (hip_z - ankle_z), side)
    return hip, knee, ankle, toe


def arm(points, height, armpit, side):
    torso = torso_run(points, armpit)
    edge = max(abs(torso[0, 0]), abs(torso[-1, 0]))
    track = arm_track(points, armpit, side, edge * 0.5)
    shoulder = np.array([
        side * max(edge * 0.95, SHOULDER_HALF_WIDTH_FLOOR * height),
        torso[:, 1].mean(),
        max(armpit + SHOULDER_ABOVE_ARMPIT * height, SHOULDER_HEIGHT_FLOOR * height),
    ])
    bottom = track[-1]
    wrist = track_at(track, bottom[2] + WRIST_ABOVE_HAND * height)
    elbow = track_at(track, shoulder[2] - ELBOW_ALONG_ARM * (shoulder[2] - wrist[2]))
    hand_tip = bottom + np.array([0.0, 0.0, STEP])
    collar = np.array([0.2 * shoulder[0], shoulder[1], shoulder[2] - 0.005])
    return collar, shoulder, elbow, wrist, hand_tip


def find_joints(points):
    height = points[:, 2].max()
    crotch = crotch_height(points, height)
    armpit = armpit_height(points, height, crotch)
    joints = {}
    for side, suffix in SIDES.items():
        for name, point in zip(('hip', 'knee', 'ankle', 'toe'), legs(points, height, crotch, side)):
            joints[f'{name}.{suffix}'] = point
        for name, point in zip(('collar', 'shoulder', 'elbow', 'wrist', 'hand_tip'),
                               arm(points, height, armpit, side)):
            joints[f'{name}.{suffix}'] = point
    shoulder_z = joints['shoulder.L'][2]
    neck_z = shoulder_z + NECK_ALONG_HEAD * (height - shoulder_z)
    hips_z = hip_height(height, crotch) + 0.02
    joints['hips'] = column(points, hips_z)
    joints['spine'] = column(points, hips_z + SPINE_ALONG_TORSO * (neck_z - hips_z))
    joints['chest'] = column(points, hips_z + CHEST_ALONG_TORSO * (neck_z - hips_z))
    joints['chest_top'] = column(points, neck_z)
    joints['neck'] = column(points, neck_z)
    joints['head'] = column(points, shoulder_z + HEAD_ALONG_HEAD * (height - shoulder_z))
    joints['crown'] = np.array([0.0, joints['head'][1], height])
    return {name: Vector(point) for name, point in joints.items()}
