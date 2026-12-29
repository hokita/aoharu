import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from rider.pinned import require_pinned_blender
from rider.render import render_views

require_pinned_blender()
render_views(pathlib.Path(sys.argv[sys.argv.index('--') + 1]))
