from typing import NamedTuple

import bpy
import numpy as np

from .feet import frames, use_action

STRETCHED = 1.5
SQUASHED = 0.6
SHARES = ('stretched', 'squashed')


class Joint(NamedTuple):
    bone: str
    radius: float


JOINTS = {
    'shoulder.L': Joint('LeftArm', 0.09),
    'shoulder.R': Joint('RightArm', 0.09),
    'elbow.L': Joint('LeftForeArm', 0.08),
    'elbow.R': Joint('RightForeArm', 0.08),
    'hip.L': Joint('LeftUpLeg', 0.11),
    'hip.R': Joint('RightUpLeg', 0.11),
    'knee.L': Joint('LeftLeg', 0.09),
    'knee.R': Joint('RightLeg', 0.09),
    'ankle.L': Joint('LeftFoot', 0.08),
    'ankle.R': Joint('RightFoot', 0.08),
    'neck': Joint('Neck', 0.08),
}
POSES = ['stance@mid', 'carve_left@mid', 'carve_right@mid', 'jump@mid', 'landing@low', 'grab_indy@end', 'grab_nose@end', 'fall@mid']


def in_plane(triangles):
    first = triangles[:, 1] - triangles[:, 0]
    second = triangles[:, 2] - triangles[:, 0]
    return first, second


def principal_stretches(rest, posed):
    first, second = in_plane(rest)
    normal = np.cross(first, second)
    u = first / np.linalg.norm(first, axis=1, keepdims=True)
    v = np.cross(normal / np.linalg.norm(normal, axis=1, keepdims=True), u)
    flat = np.stack([np.stack([(first * u).sum(1), (first * v).sum(1)], 1), np.stack([(second * u).sum(1), (second * v).sum(1)], 1)], 2)
    moved = np.stack(in_plane(posed), 2)
    return np.linalg.svd(moved @ np.linalg.inv(flat), compute_uv=False)


def rest_areas(rest):
    return np.linalg.norm(np.cross(*in_plane(rest)), axis=1) / 2


def area_shares(rest, posed):
    areas = rest_areas(rest)
    stretches = principal_stretches(rest, posed)
    total = areas.sum()
    return (float(areas[stretches[:, 0] > STRETCHED].sum() / total * 100),
            float(areas[stretches[:, 1] < SQUASHED].sum() / total * 100))


def triangles_of(mesh):
    mesh.data.calc_loop_triangles()
    corners = np.empty(len(mesh.data.loop_triangles) * 3, int)
    mesh.data.loop_triangles.foreach_get('vertices', corners)
    return corners.reshape(-1, 3)


def world_points(meshes):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    points = []
    for mesh in meshes:
        evaluated = mesh.evaluated_get(depsgraph)
        data = evaluated.to_mesh()
        flat = np.empty(len(data.vertices) * 3)
        data.vertices.foreach_get('co', flat)
        world = np.array(evaluated.matrix_world)
        points.append(flat.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3])
        evaluated.to_mesh_clear()
    return points


def joint_head(rig, bone):
    return np.array(rig.matrix_world @ next(b for b in rig.pose.bones if b.name.endswith(bone)).head)


def pose_frame(rig, action, where):
    first, last = (int(f) for f in action.frame_range)
    if where == 'mid':
        return (first + last) // 2
    if where == 'end':
        return last

    def hip_height(frame):
        bpy.context.scene.frame_set(frame)
        return joint_head(rig, 'Hips')[2]
    return min(range(first, last + 1), key=hip_height)


def near_joint(rest, triangles, centre, radius):
    return np.linalg.norm(rest[triangles].mean(1) - centre, axis=1) < radius


def solid(rest, triangles):
    return rest_areas(rest[triangles]) > 1e-12


def joint_shares(rig, meshes, joints=JOINTS, poses=POSES):
    triangles = [triangles_of(mesh) for mesh in meshes]
    shown = rig.data.pose_position
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    rest = world_points(meshes)
    chosen = {name: [tris[near_joint(points, tris, joint_head(rig, joint.bone), joint.radius) & solid(points, tris)]
                     for points, tris in zip(rest, triangles)]
              for name, joint in joints.items()}
    rig.data.pose_position = 'POSE'
    totals = {name: np.zeros(2) for name in joints}
    try:
        for spec in poses:
            clip, where = spec.split('@')
            action = bpy.data.actions[clip]
            use_action(rig, action)
            bpy.context.scene.frame_set(pose_frame(rig, action, where))
            bpy.context.view_layer.update()
            posed = world_points(meshes)
            for name, picked in chosen.items():
                before = np.concatenate([points[tris] for points, tris in zip(rest, picked)])
                after = np.concatenate([points[tris] for points, tris in zip(posed, picked)])
                totals[name] += area_shares(before, after)
    finally:
        rig.data.pose_position = shown
    return {name: dict(zip(SHARES, (float(v) for v in total / len(poses)))) for name, total in totals.items()}


def dominant_bones(mesh, triangles):
    names = [group.name for group in mesh.vertex_groups]
    weights = np.zeros((len(mesh.data.vertices), len(names)))
    for vertex in mesh.data.vertices:
        for group in vertex.groups:
            weights[vertex.index, group.group] = group.weight
    return np.array(names)[weights[triangles].sum(1).argmax(1)]


def damaged_share(rest, posed, areas):
    stretches = principal_stretches(rest, posed)
    damaged = (stretches[:, 0] > STRETCHED) | (stretches[:, 1] < SQUASHED)
    return float(areas[damaged].sum() / areas.sum())


def zone_damage(rig, mesh, bones, step):
    shown = rig.data.pose_position
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    rest = world_points([mesh])[0]
    triangles = triangles_of(mesh)
    triangles = triangles[solid(rest, triangles)]
    triangles = triangles[np.isin(dominant_bones(mesh, triangles), bones)]
    areas = rest_areas(rest[triangles])
    rig.data.pose_position = 'POSE'
    found = {}
    try:
        for action in sorted(bpy.data.actions, key=lambda action: action.name):
            use_action(rig, action)
            worst = (0.0, 0)
            for frame in frames(action)[::step]:
                bpy.context.scene.frame_set(frame)
                worst = max(worst, (damaged_share(rest[triangles], world_points([mesh])[0][triangles], areas), frame))
            found[action.name] = worst
    finally:
        rig.data.pose_position = shown
    return found


def allowed(baseline, name, share):
    for entry in baseline['accepted']:
        if entry['joint'] == name and entry['share'] == share:
            return entry['value'], 'the accepted', f"; accepted because {entry['reason']}"
    return baseline['shipped'][name][share], 'the shipped rider', ''


def regressions(current, baseline, tolerance):
    found = []
    for name, shares in current.items():
        if name not in baseline['shipped']:
            found.append(f'{name} has no baseline')
            continue
        for share in SHARES:
            now = shares[share]
            limit, label, reason = allowed(baseline, name, share)
            if now > limit + tolerance:
                found.append(f'{name} {share} {now:.1f}% of the area, {label} {limit:.1f}% (allowed +{tolerance:.1f} points){reason}')
    return found


def is_shares(value):
    return isinstance(value, dict) and all(isinstance(value.get(share), (int, float)) for share in SHARES)


def is_accepted(entry, shipped):
    return (isinstance(entry, dict) and entry.get('joint') in shipped and entry.get('share') in SHARES
            and isinstance(entry.get('value'), (int, float)) and isinstance(entry.get('reason'), str) and entry['reason'].strip() != '')


def parse_baseline(value):
    shipped = value.get('shipped') if isinstance(value, dict) else None
    accepted = value.get('accepted') if isinstance(value, dict) else None
    if (isinstance(shipped, dict) and all(is_shares(shares) for shares in shipped.values())
            and isinstance(accepted, list) and all(is_accepted(entry, shipped) for entry in accepted)):
        return {'shipped': shipped, 'accepted': accepted}
    raise ValueError('the stretch baseline needs shipped shares per joint and accepted differences with reasons')
