import bmesh
import bpy
import numpy as np

SEAM_WELD = 1e-4
HEAD_BONES = ('Head', 'Neck')


def srgb(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def sample(image, coords):
    height, width = image.shape[:2]
    xs = np.clip((coords[:, 0] * width).astype(int), 0, width - 1)
    ys = np.clip((coords[:, 1] * height).astype(int), 0, height - 1)
    return image[ys, xs]


def face_samples(obj, face):
    uv = obj.data.uv_layers.active.data
    corners = np.array([uv[index].uv for index in face.loop_indices], np.float32)
    centre = corners.mean(axis=0)
    return np.vstack([centre, (corners + centre) / 2])


def head_share(obj, face, head_groups):
    total = head = 0.0
    for index in face.vertices:
        for group in obj.data.vertices[index].groups:
            total += group.weight
            head += group.weight if group.group in head_groups else 0.0
    return head / total if total else 0.0


def head_faces(obj):
    head_groups = {group.index for group in obj.vertex_groups if group.name.split(':')[-1] in HEAD_BONES}
    return [face.index for face in obj.data.polygons if head_share(obj, face, head_groups) > 0.5]


def face_labels(obj, image, palette):
    names = list(palette)
    colours = np.stack([srgb(palette[name]) for name in names])
    labels = {}
    for face in obj.data.polygons:
        samples = sample(image, face_samples(obj, face))
        nearest = np.linalg.norm(samples[:, None] - colours[None], axis=2).argmin(axis=1)
        labels[face.index] = names[np.bincount(nearest, minlength=len(names)).argmax()]
    return labels


def above_tips(obj, labels, percentile):
    polygons = obj.data.polygons
    tips = [polygons[index].center.z for index, name in labels.items() if name == 'tips']
    if not tips:
        return sorted(labels)
    floor = np.percentile(tips, percentile)
    return sorted(index for index in labels if polygons[index].center.z >= floor)


def cut_faces(obj, faces, name):
    mesh = obj.data.copy()
    mesh.name = name
    keep = set(faces)
    edit = bmesh.new()
    edit.from_mesh(mesh)
    bmesh.ops.delete(edit, geom=[face for face in edit.faces if face.index not in keep], context='FACES')
    edit.to_mesh(mesh)
    edit.free()
    cut = bpy.data.objects.new(name, mesh)
    cut.matrix_world = obj.matrix_world
    for collection in obj.users_collection:
        collection.objects.link(cut)
    return cut


def position_key(co):
    return tuple(round(value / SEAM_WELD) for value in co)


def face_neighbours(obj):
    vertices = obj.data.vertices
    keys = [position_key(vertex.co) for vertex in vertices]
    touching = {}
    for face in obj.data.polygons:
        for index in face.vertices:
            touching.setdefault(keys[index], set()).add(face.index)
    return {face.index: set().union(*(touching[keys[index]] for index in face.vertices)) for face in obj.data.polygons}


def grown(selection, neighbours):
    return set().union(selection, *(neighbours[index] for index in selection))


def shrunk(selection, neighbours):
    return {index for index in selection if neighbours[index] <= selection}


def islands(selection, neighbours):
    left = set(selection)
    while left:
        island, frontier = set(), [left.pop()]
        while frontier:
            index = frontier.pop()
            island.add(index)
            reached = neighbours[index] & left
            left -= reached
            frontier.extend(reached)
        yield island


def largest_island(selection, neighbours):
    return max(islands(selection, neighbours), key=len, default=set())


def specks(assignment, neighbours, share):
    found = []
    for name in set(assignment.values()):
        parts = list(islands([index for index, part in assignment.items() if part == name], neighbours))
        minimum = share * max(len(island) for island in parts)
        found += [island for island in parts if len(island) < minimum]
    return found


def absorb_specks(obj, assignment, share):
    neighbours = face_neighbours(obj)
    absorbed = dict(assignment)
    for island in specks(assignment, neighbours, share):
        around = [assignment[index] for face in island for index in neighbours[face] - island]
        if around:
            winner = max(set(around), key=around.count)
            absorbed.update(dict.fromkeys(island, winner))
    return absorbed


def closed_selection(obj, faces, rings):
    neighbours = face_neighbours(obj)
    selection = set(faces)
    for _ in range(rings):
        selection = grown(selection, neighbours)
    for _ in range(rings):
        selection = shrunk(selection, neighbours)
    return sorted(largest_island(selection, neighbours))
