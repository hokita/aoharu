import bmesh

from props.paint import finish, linear, paint_faces, vertex_colour_material

STEPS = 16
COLUMNS = 4
SNOW = linear('eef3fa')
SIDE = linear('a9b8cf')


def ramp_point(column, step):
    t = step / STEPS
    return (column / COLUMNS - 0.5, -t, t * t)


def build_kicker():
    bm = bmesh.new()
    top = [[bm.verts.new(ramp_point(c, s)) for c in range(COLUMNS + 1)] for s in range(STEPS + 1)]
    wall = [bm.verts.new((c / COLUMNS - 0.5, -1.0, 0.0)) for c in range(COLUMNS + 1)]
    snow_faces = set()
    for s in range(STEPS):
        for c in range(COLUMNS):
            face = bm.faces.new((top[s][c], top[s][c + 1], top[s + 1][c + 1], top[s + 1][c]))
            snow_faces.add(face)
    for c in range(COLUMNS):
        bm.faces.new((top[STEPS][c], top[STEPS][c + 1], wall[c + 1], wall[c]))
    left = [top[s][0] for s in range(STEPS + 1)] + [wall[0]]
    right = [top[s][COLUMNS] for s in range(STEPS + 1)] + [wall[COLUMNS]]
    bm.faces.new(left)
    bm.faces.new(list(reversed(right)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    paint_faces(bm, lambda face, _loop: SNOW if face in snow_faces else SIDE)
    return finish(bm, 'kicker', [vertex_colour_material('kicker')])
