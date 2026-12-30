import math


def add_snow_mound(bm, centre, radius, height, sides):
    x, y = centre
    apex = bm.verts.new((x, y, height))
    ring = [bm.verts.new((x + radius * math.cos(a), y + radius * math.sin(a), 0.0))
            for a in (2 * math.pi * i / sides for i in range(sides))]
    return {bm.faces.new((apex, ring[i], ring[(i + 1) % sides])) for i in range(sides)}
