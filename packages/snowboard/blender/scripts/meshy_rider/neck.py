import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from .feet import frames, pose_bone, use_action

WELD = 5
MIN_RIM = 30
AZIMUTHS = range(0, 360, 45)
ELEVATIONS = (15, 45)
SPOKE_STEP = 4
SPOKE_SHARES = (0.3, 0.6, 0.85)
RAY_START = 1.0
HOOD_WEDGE = 45
REST_FRONT = Vector((0.0, -1.0, 0.0))


def posed_points(obj):
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    points = np.array([(obj.matrix_world @ vertex.co)[:] for vertex in mesh.vertices])
    evaluated.to_mesh_clear()
    return points


def posed_tree(obj):
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    surface = bmesh.new()
    surface.from_mesh(evaluated.to_mesh())
    surface.transform(obj.matrix_world)
    evaluated.to_mesh_clear()
    tree = BVHTree.FromBMesh(surface)
    surface.free()
    return tree


def welded_boundary_loops(points, polygons):
    key = [tuple(p) for p in np.round(points, WELD)]
    weld = {}
    welded = [weld.setdefault(k, i) for i, k in enumerate(key)]
    edges = {}
    for polygon in polygons:
        ring = [welded[i] for i in polygon]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            edge = (min(a, b), max(a, b))
            edges[edge] = edges.get(edge, 0) + 1
    links = {}
    for (a, b), count in edges.items():
        if count == 1:
            links.setdefault(a, []).append(b)
            links.setdefault(b, []).append(a)
    return connected(links)


def connected(links):
    seen, loops = set(), []
    for start in links:
        if start in seen:
            continue
        stack, loop = [start], []
        while stack:
            vertex = stack.pop()
            if vertex not in seen:
                seen.add(vertex)
                loop.append(vertex)
                stack.extend(links[vertex])
        loops.append(loop)
    return loops


def neck_rim(head, jacket):
    points = posed_points(jacket)
    polygons = [list(polygon.vertices) for polygon in jacket.data.polygons]
    tree = posed_tree(head)
    loops = [loop for loop in welded_boundary_loops(points, polygons) if len(loop) >= MIN_RIM]
    return min(loops, key=lambda loop: np.mean([tree.find_nearest(points[i])[3] for i in loop]))


def view_directions():
    def direction(azimuth, elevation):
        a, e = math.radians(azimuth), math.radians(elevation)
        return Vector((math.cos(e) * math.sin(a), -math.cos(e) * math.cos(a), math.sin(e)))

    return [direction(a, e) for a in AZIMUTHS for e in ELEVATIONS]


def chest_front(rig):
    chest = pose_bone(rig, 'Spine2')
    turn = (rig.matrix_world @ chest.matrix).to_3x3() @ chest.bone.matrix_local.to_3x3().inverted()
    front = turn @ REST_FRONT
    return Vector((front.x, front.y, 0.0)).normalized()


def outside_hood(centre, point, front):
    spoke = Vector(point - centre)
    spoke.z = 0.0
    return spoke.length == 0 or spoke.normalized().dot(front) > -math.cos(math.radians(HOOD_WEDGE))


def opening_targets(ring, front):
    centre = ring.mean(0)
    spokes = [point for point in ring[::SPOKE_STEP] if outside_hood(centre, point, front)]
    return [Vector(centre + share * (point - centre)) for point in spokes for share in SPOKE_SHARES]


def sees_inside(trees, target, direction):
    hits = [(hit[3], name, hit[1]) for name, tree in trees.items() for hit in [tree.ray_cast(target + direction * RAY_START, -direction, 2 * RAY_START)] if hit[0] is not None]
    if not hits:
        return True
    _, name, normal = min(hits, key=lambda hit: hit[0])
    return name == 'jacket' and normal.dot(direction) < 0


def inside_share(parts, rim, front):
    trees = {name: posed_tree(part) for name, part in parts.items()}
    targets = opening_targets(posed_points(parts['jacket'])[rim], front)
    seen = [sees_inside(trees, target, direction) for direction in view_directions() for target in targets]
    return sum(seen) / len(seen)


def neck_views(rig, parts, step):
    rim = neck_rim(parts['head'], parts['jacket'])
    found = {}
    for action in sorted(bpy.data.actions, key=lambda action: action.name):
        use_action(rig, action)
        found[action.name] = {}
        for frame in frames(action)[::step]:
            bpy.context.scene.frame_set(frame)
            found[action.name][frame] = inside_share(parts, rim, chest_front(rig))
    rig.animation_data.action = None
    rig.animation_data.use_nla = True
    return found
