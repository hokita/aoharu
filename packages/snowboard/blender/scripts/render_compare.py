import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import bpy

from rider.pinned import require_pinned_blender
from trellis_rider.render import compare_with_sheet, render_views

require_pinned_blender()
directory = pathlib.Path(sys.argv[sys.argv.index('--') + 1])
directory.mkdir(parents=True, exist_ok=True)
render_views(directory, bpy.data.objects['rig'])
compare_with_sheet(directory)
