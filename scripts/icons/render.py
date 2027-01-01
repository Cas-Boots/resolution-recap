"""Renders the icons of the app. Needs Python 3.13 with `pip install bpy pillow`.

python scripts/icons/render.py              everything
python scripts/icons/render.py padel app    only these; `app` is the app icon
OUT=/tmp/icons SIZE=256 SAMPLES=16 python ...   a quick look, somewhere else
"""
import inspect
import os
import sys
import tempfile
import time

from PIL import Image, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kit
import models
import people

OUT = os.environ.get('OUT')
SPORTS = OUT or os.path.join(HERE, '../../src/lib/sport-icons')
STATIC = OUT or os.path.join(HERE, '../../static')
SAMPLES = int(os.environ.get('SAMPLES', 48))
# Helpers take arguments, icons do not
ICONS = {n: f for m in (models, people) for n, f in vars(m).items() if inspect.isfunction(f) and f.__module__ == m.__name__ and not inspect.signature(f).parameters}


def render(name, size, scale=1):
    kit.reset()
    kit._mats.clear()
    tilt = ICONS[name]() or (16, -24, 0)
    path = os.path.join(tempfile.mkdtemp(), name + '.png')
    if name == 'app':
        kit.root.scale = (.53 * scale,) * 3
        kit.root.location = (-.07 * scale, .07 * scale, 0)
        kit.render(path, size, (28, -14, 0), SAMPLES, fit=False, scene=True)
    else:
        kit.render(path, size, tilt, SAMPLES)
    return ImageEnhance.Color(Image.open(path)).enhance(1.15)


os.makedirs(SPORTS, exist_ok=True)
for name in sys.argv[1:] or ICONS:
    start = time.time()
    if name == 'app':
        size = int(os.environ.get('SIZE', 1024))
        big = render(name, size).convert('RGB')
        for file, to in (('icon-512', 512), ('icon-192', 192), ('apple-touch-icon', 180), ('favicon', 64)):
            big.resize((to, to), Image.LANCZOS).save(os.path.join(STATIC, file + '.png'), optimize=True)
        # Android cuts a circle out of this one
        render(name, size, .76).convert('RGB').resize((512, 512), Image.LANCZOS).save(os.path.join(STATIC, 'icon-maskable.png'), optimize=True)
    else:
        render(name, int(os.environ.get('SIZE', 384))).save(os.path.join(SPORTS, name.replace('_', '-') + '.webp'), quality=82, method=6)
    print(name, round(time.time() - start, 1), flush=True)
