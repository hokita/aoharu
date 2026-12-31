import json
import pathlib
import struct

from common.scene import reset_scene

from .clips import import_glb
from .seams import join_seams

GLB_HEADER = struct.Struct('<III')
CHUNK_HEADER = struct.Struct('<II')
KTX2_EXTENSION = 'KHR_texture_basisu'


def uses_ktx2(path):
    with open(path, 'rb') as glb:
        glb.read(GLB_HEADER.size)
        length, _ = CHUNK_HEADER.unpack(glb.read(CHUNK_HEADER.size))
        document = json.loads(glb.read(length))
    return KTX2_EXTENSION in document.get('extensionsUsed', [])


def refuse_ktx2(path, raw_name):
    if uses_ktx2(path):
        raise ValueError(f'{path} has KTX2 textures, which Blender renders magenta; render blender/out/meshy/{raw_name} instead')


def load_rider(rider_glb, board_glb):
    refuse_ktx2(pathlib.Path(rider_glb), 'rider.raw.glb')
    refuse_ktx2(pathlib.Path(board_glb), 'board.raw.glb')
    reset_scene()
    rider = import_glb(rider_glb)
    rig = next(obj for obj in rider if obj.type == 'ARMATURE')
    for part in [obj for obj in rider if obj.type == 'MESH' and obj.find_armature() is rig]:
        join_seams(part)
    board = next(obj for obj in import_glb(board_glb) if obj.type == 'MESH')
    return rig, board
