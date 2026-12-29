from mathutils import Vector

SOLE = 0.024
ANKLE = 0.11
KNEE = 0.47
HIP = 0.84
PELVIS = 0.92
SPINE = 1.05
CHEST = 1.20
NECK = 1.35
HEAD_SCALE = 1.12
CHIN = 1.385
HEAD_CENTRE = 1.50
CROWN = 1.62

HIP_X = 0.085
FOOT_X = 0.115

HEAD_HALF_WIDTH = 0.078
HEAD_HALF_DEPTH = 0.092


def mirrored(point, side):
    return Vector((point[0] * side, point[1], point[2]))


SHOULDER = Vector((0.158, 0.0, 1.275))
ELBOW = Vector((0.27, 0.015, 1.065))
WRIST = Vector((0.355, -0.005, 0.875))
HAND = Vector((0.378, -0.012, 0.83))
HIP_JOINT = Vector((HIP_X, 0.0, HIP))
KNEE_JOINT = Vector((0.1, -0.01, KNEE))
ANKLE_JOINT = Vector((FOOT_X, 0.0, ANKLE))
TOE = Vector((FOOT_X, -0.13, SOLE + 0.03))
