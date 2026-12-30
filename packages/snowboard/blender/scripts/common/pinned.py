import pathlib

import bpy

VERSION_FILE = pathlib.Path(__file__).resolve().parents[2] / 'VERSION'


def require_pinned_blender():
    pinned = VERSION_FILE.read_text().strip()
    if bpy.app.version_string != pinned:
        raise SystemExit(f'Blender {pinned} is pinned in {VERSION_FILE}; '
                         f'this is {bpy.app.version_string}')
