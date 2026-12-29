import bpy
import numpy as np

from rider.rig import build_armature

from .landmarks import find_joints


SURFACE_SAMPLES = 60_000
SAMPLE_SEED = 7


def surface_points(obj, count=SURFACE_SAMPLES):
    mesh = obj.data
    mesh.calc_loop_triangles()
    corners = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
    mesh.loop_triangles.foreach_get('vertices', corners)
    positions = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get('co', positions)
    triangles = positions.reshape(-1, 3)[corners.reshape(-1, 3)]
    areas = np.linalg.norm(np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0]), axis=1)
    random = np.random.default_rng(SAMPLE_SEED)
    chosen = random.choice(len(triangles), size=count, p=areas / areas.sum())
    u, v = random.random(count), random.random(count)
    flip = u + v > 1
    u[flip], v[flip] = 1 - u[flip], 1 - v[flip]
    a, b, c = triangles[chosen, 0], triangles[chosen, 1], triangles[chosen, 2]
    return a + (b - a) * u[:, None] + (c - a) * v[:, None]


def unweighted(body, bone_names):
    names = {g.index: g.name for g in body.vertex_groups}
    return [v.index for v in body.data.vertices
            if sum(g.weight for g in v.groups if names[g.group] in bone_names) <= 0.0]


def rig_from_mesh(body):
    joints = find_joints(surface_points(body))
    rig = build_armature(joints)
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    missing = unweighted(body, set(rig.data.bones.keys()))
    if missing:
        raise ValueError(f'bone heat left {len(missing)} of {len(body.data.vertices)} vertices unweighted')
    return rig
