import math

import bmesh
import bpy
from mathutils import Vector


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh_object(name, bm):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return link(bpy.data.objects.new(name, mesh))


def ring_frame(tangent, reference):
    side = reference - tangent * reference.dot(tangent)
    if side.length < 1e-6:
        side = Vector((0.0, 1.0, 0.0)) - tangent * tangent.y
    side.normalize()
    return side, tangent.cross(side).normalized()


def station_tangents(points):
    tangents = []
    for i, p in enumerate(points):
        before = points[max(i - 1, 0)]
        after = points[min(i + 1, len(points) - 1)]
        tangents.append((after - before).normalized())
    return tangents


def loft(name, stations, segments=16, reference=Vector((1, 0, 0)), caps=(True, True)):
    points = [Vector(s[0]) for s in stations]
    tangents = station_tangents(points)
    bm = bmesh.new()
    rings = []
    for (_, rx, ry, *shape), p, t in zip(stations, points, tangents):
        side, fwd = ring_frame(t, reference)
        bend = shape[0] if shape else None
        ring = []
        for k in range(segments):
            a = 2 * math.pi * k / segments
            mx, my = bend(a) if bend else (1.0, 1.0)
            offset = side * (rx * mx * math.cos(a)) + fwd * (ry * my * math.sin(a))
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(segments):
            n = (k + 1) % segments
            bm.faces.new((r0[k], r0[n], r1[n], r1[k]))
    if caps[0]:
        cap(bm, rings[0], points[0], reverse=True)
    if caps[1]:
        cap(bm, rings[-1], points[-1], reverse=False)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_object(name, bm)


def cap(bm, ring, centre, reverse):
    middle = bm.verts.new(centre)
    count = len(ring)
    for k in range(count):
        tri = (ring[k], ring[(k + 1) % count], middle)
        bm.faces.new(tuple(reversed(tri)) if reverse else tri)


def ellipsoid(name, centre, radii, segments=16, rings=10):
    bm = bmesh.new()
    scale = Vector(radii)
    origin = Vector(centre)

    def point(x, y, z):
        return bm.verts.new(origin + Vector((x * scale.x, y * scale.y, z * scale.z)))

    bottom = point(0.0, 0.0, -1.0)
    bands = []
    for r in range(1, rings):
        polar = math.pi * r / rings
        band = []
        for k in range(segments):
            a = 2 * math.pi * k / segments
            band.append(point(math.sin(polar) * math.cos(a), math.sin(polar) * math.sin(a),
                              -math.cos(polar)))
        bands.append(band)
    top = point(0.0, 0.0, 1.0)
    for k in range(segments):
        n = (k + 1) % segments
        bm.faces.new((bands[0][n], bands[0][k], bottom))
        for lower, upper in zip(bands, bands[1:]):
            bm.faces.new((lower[k], lower[n], upper[n], upper[k]))
        bm.faces.new((bands[-1][k], bands[-1][n], top))
    return mesh_object(name, bm)


def box(name, centre, size, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector(centre) + Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES')
    return mesh_object(name, bm)


def thicken(bm, thickness):
    bm.normal_update()
    boundary = [e for e in bm.edges if e.is_boundary]
    faces = list(bm.faces)
    inner = {v: bm.verts.new(v.co - v.normal * thickness) for v in list(bm.verts)}
    for face in faces:
        bm.faces.new([inner[v] for v in reversed(face.verts)])
    for edge in boundary:
        loop = next(lp for lp in edge.link_faces[0].loops if lp.edge == edge)
        a, b = loop.vert, loop.link_loop_next.vert
        bm.faces.new((b, a, inner[a], inner[b]))


def deform(obj, fn):
    for v in obj.data.vertices:
        v.co = fn(v.co.copy())
    obj.data.update()


def subdivide(obj, levels=1):
    modifier = obj.modifiers.new('subdivide', 'SUBSURF')
    modifier.levels = levels
    modifier.render_levels = levels
    bake(obj)


def bake(obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    mesh = bpy.data.meshes.new_from_object(evaluated, depsgraph=depsgraph)
    old = obj.data
    obj.modifiers.clear()
    obj.data = mesh
    mesh.name = obj.name
    bpy.data.meshes.remove(old)


def assign(obj, material_for_face):
    mesh = obj.data
    names = []
    for poly in mesh.polygons:
        names.append(material_for_face(Vector(poly.center), Vector(poly.normal)))
    for name in sorted(set(names)):
        mesh.materials.append(bpy.data.materials[name])
    index = {name: i for i, name in enumerate(sorted(set(names)))}
    for poly, name in zip(mesh.polygons, names):
        poly.material_index = index[name]


def solid(obj, material_name):
    assign(obj, lambda _c, _n: material_name)
    return obj


def shade_smooth(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True
