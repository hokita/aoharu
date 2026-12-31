import bmesh
import bpy
from mathutils import Matrix


def open_dome(name, radius, cut, subdivisions=5):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius, matrix=Matrix.Identity(4))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > cut], context='FACES')
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj
