import numpy as np

RIDER_HEIGHT = 1.66
ARM_BAND = (0.45, 0.8)
FOOT_BAND = (0.0, 0.04)
SHIN_BAND = (0.1, 0.2)
STANCE_BAND = (0.0, 0.12)


def yaw_matrix(degrees):
    angle = np.radians(degrees)
    c, s = np.cos(angle), np.sin(angle)
    return np.array([[c, -s, 0.0], [s, c, 0.0], [0.0, 0.0, 1.0]])


def band(points, fractions):
    low, high = points[:, 2].min(), points[:, 2].max()
    bottom, top = (low + f * (high - low) for f in fractions)
    return points[(points[:, 2] >= bottom) & (points[:, 2] <= top)]


def upright_yaw(points):
    arms = band(points, ARM_BAND)
    base = 90 if np.ptp(arms[:, 1]) > np.ptp(arms[:, 0]) else 0
    turned = points @ yaw_matrix(base).T
    toes_ahead = band(turned, FOOT_BAND)[:, 1].mean() - band(turned, SHIN_BAND)[:, 1].mean()
    return (base + (180 if toes_ahead > 0 else 0)) % 360


def normalising_matrix(points, height=RIDER_HEIGHT):
    rotation = yaw_matrix(upright_yaw(points))
    turned = points @ rotation.T
    scale = height / np.ptp(turned[:, 2])
    scaled = turned * scale
    offset = -np.array([
        (scaled[:, 0].min() + scaled[:, 0].max()) / 2,
        band(scaled, STANCE_BAND)[:, 1].mean(),
        scaled[:, 2].min(),
    ])
    matrix = np.eye(4)
    matrix[:3, :3] = rotation * scale
    matrix[:3, 3] = offset
    return matrix
