"""Small modelling kit on top of Blender (pip install bpy) for the 3D icons.

X is right, Y is up, Z comes towards you. Sizes are free: every icon is scaled to fill its picture.
"""
import math
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

D = bpy.data
root = None


def reset():
    global root
    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = D.objects.new('root', None)
    bpy.context.scene.collection.objects.link(root)


def hexc(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)


_mats = {}


def mat(color, rough=.3, metal=0, coat=.6, soft=.12, glass=0, glow=0):
    """Glossy plastic by default. rough=.8, coat=0 is cloth or rubber; metal=1 is metal."""
    key = (color, rough, metal, coat, soft, glass, glow)
    if key in _mats:
        try:
            _mats[key].name
            return _mats[key]
        except ReferenceError:
            pass
    m = D.materials.new('m')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    i = b.inputs
    i['Base Color'].default_value = hexc(color)
    i['Roughness'].default_value = rough
    i['Metallic'].default_value = metal
    i['Coat Weight'].default_value = coat
    i['Coat Roughness'].default_value = .08
    if soft and not metal:
        i['Subsurface Weight'].default_value = soft
        i['Subsurface Radius'].default_value = (.3, .2, .15)
        i['Subsurface Scale'].default_value = .25
    i['Transmission Weight'].default_value = glass
    if glow:
        i['Emission Color'].default_value = hexc(color)
        i['Emission Strength'].default_value = glow
    _mats[key] = m
    return m


def rubber(c):
    return mat(c, rough=.65, coat=.1)


def cloth(c):
    return mat(c, rough=.85, coat=0, soft=.2)


def metal(c='#dfe6ea', rough=.22):
    return mat(c, rough=rough, metal=1, coat=0)


def as_mat(m):
    return mat(m) if isinstance(m, str) else m


def rad(r):
    return Euler([math.radians(a) for a in r])


def add(data, m=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=None, smooth=True):
    o = D.objects.new('o', data)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent or root
    o.location = loc
    o.rotation_euler = rad(rot)
    o.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    if m is not None:
        data.materials.append(as_mat(m))
    if smooth and hasattr(data, 'polygons'):
        for p in data.polygons:
            p.use_smooth = True
    return o


def group(loc=(0, 0, 0), rot=(0, 0, 0), scale=1, parent=None):
    o = D.objects.new('g', None)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent or root
    o.location = loc
    o.rotation_euler = rad(rot)
    o.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    return o


def _mesh(bm):
    me = D.meshes.new('m')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return me


def bevel(o, width, seg=5, angle=35):
    b = o.modifiers.new('b', 'BEVEL')
    b.width = width
    b.segments = seg
    b.limit_method = 'ANGLE'
    b.angle_limit = math.radians(angle)
    n = o.modifiers.new('n', 'WEIGHTED_NORMAL')
    n.keep_sharp = False
    return o


def subsurf(o, n=3):
    s = o.modifiers.new('s', 'SUBSURF')
    s.levels = s.render_levels = n
    return o


def box(size, m, loc=(0, 0, 0), rot=(0, 0, 0), r=.08, **k):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((*size, 1)))
    return bevel(add(_mesh(bm), m, loc, rot, **k), min(r, min(size) * .49))


def cyl(radius, h, m, loc=(0, 0, 0), rot=(0, 0, 0), r=.05, r2=None, seg=96, **k):
    """Along Z; rot=(90,0,0) stands it upright, (0,90,0) lays it along X."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=radius, radius2=radius if r2 is None else r2, depth=h)
    return bevel(add(_mesh(bm), m, loc, rot, **k), min(r, h * .49, radius * .9))


def ball(radius, m, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), **k):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=48, radius=radius)
    return add(_mesh(bm), m, loc, rot, scale, **k)


def ring(R, r, m, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), **k):
    """A torus, lying flat in the picture."""
    return tube([(R * math.cos(a), R * math.sin(a), 0) for a in [i * math.tau / 24 for i in range(24)]], r, m, closed=True, loc=loc, rot=rot, scale=scale, **k)


def _spline(c, pts, closed, smooth, radii=None):
    if smooth:
        s = c.splines.new('BEZIER')
        s.bezier_points.add(len(pts) - 1)
        for i, (bp, p) in enumerate(zip(s.bezier_points, pts)):
            bp.co = (*p, 0)[:3]
            bp.handle_left_type = bp.handle_right_type = 'AUTO'
            if radii:
                bp.radius = radii[i]
    else:
        s = c.splines.new('POLY')
        s.points.add(len(pts) - 1)
        for i, (bp, p) in enumerate(zip(s.points, pts)):
            bp.co = (*(*p, 0)[:3], 1)
            if radii:
                bp.radius = radii[i]
    s.use_cyclic_u = closed
    s.resolution_u = 16
    s.use_smooth = True


def tube(pts, r, m, closed=False, smooth=True, radii=None, caps=True, **k):
    c = D.curves.new('c', 'CURVE')
    c.dimensions = '3D'
    c.bevel_depth = r
    c.bevel_resolution = 8
    c.use_fill_caps = True
    _spline(c, pts, closed, smooth, radii)
    o = add(c, m, **k)
    if caps and not closed:
        for i in (0, -1):
            ball(r * (radii[i] if radii else 1), m, (*pts[i], 0)[:3], parent=o)
    return o


def rod(a, b, r, m, **k):
    return tube([a, b], r, m, smooth=False, **k)


def plate(pts, depth, m, r=.05, smooth=False, holes=(), **k):
    """An outline in the picture plane with thickness and rounded edges."""
    c = D.curves.new('c', 'CURVE')
    c.dimensions = '2D'
    c.fill_mode = 'BOTH'
    c.extrude = max(depth / 2 - r, .001)
    c.bevel_depth = r
    c.offset = -r
    c.bevel_resolution = 5
    _spline(c, pts, True, smooth)
    for h in holes:
        _spline(c, h, True, smooth)
    return add(c, m, **k)


def rounded(pts, r, n=8):
    """Rounds the corners of an outline; r is one size or one per corner."""
    out = []
    for i, p in enumerate(pts):
        p, a, b = Vector(p), Vector(pts[i - 1]), Vector(pts[(i + 1) % len(pts)])
        q = r[i] if isinstance(r, (list, tuple)) else r
        u, v = a - p, b - p
        d = min(q, u.length * .49, v.length * .49)
        s, e = p + u.normalized() * d, p + v.normalized() * d
        for j in range(n + 1):
            t = j / n
            out.append(tuple(s * (1 - t) ** 2 + p * 2 * t * (1 - t) + e * t * t))
    return out


def ellipse(rx, ry, cx=0, cy=0, n=48, a0=0, a1=360):
    step = (a1 - a0) / (n if a1 - a0 >= 360 else n - 1)
    return [(cx + rx * math.cos(math.radians(a0 + i * step)), cy + ry * math.sin(math.radians(a0 + i * step))) for i in range(n)]


def lathe(profile, m, smooth=True, n=96, thick=0, **k):
    """Turns a profile of (radius, height) around the upright axis."""
    bm = bmesh.new()
    rings = []
    for rr, y in profile:
        rings.append([bm.verts.new((max(rr, .0005) * math.cos(i * math.tau / n), y, max(rr, .0005) * math.sin(i * math.tau / n))) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if not thick:
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1][::-1])
    o = add(_mesh(bm), m, **k)
    if thick:
        s = o.modifiers.new('t', 'SOLIDIFY')
        s.thickness = thick
        s.offset = 0
    if smooth:
        bevel(o, .04, 3, 30)
    return o


def loft(sections, m, n=24, sub=2, cap=True, power=2, **k):
    """A skin over cross-sections (centre, u, v): ellipses spanned by the vectors u and v. power > 2 makes them squarer."""
    bm = bmesh.new()
    rings = []
    for c, u, v in sections:
        c, u, v = Vector(c), Vector(u), Vector(v)
        row = []
        for i in range(n):
            a = i * math.tau / n
            x, y = math.cos(a), math.sin(a)
            x = math.copysign(abs(x) ** (2 / power), x)
            y = math.copysign(abs(y) ** (2 / power), y)
            row.append(bm.verts.new(c + u * x + v * y))
        rings.append(row)
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap:
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1][::-1])
    return subsurf(add(_mesh(bm), m, **k), sub)


def cut(o, cutter):
    """Takes the shape of cutter out of o."""
    b = o.modifiers.new('cut', 'BOOLEAN')
    b.object = cutter
    b.operation = 'DIFFERENCE'
    b.solver = 'EXACT'
    cutter.hide_render = True
    cutter['cutter'] = True
    return o


def blob(parts, m, res=.05, threshold=.6, **k):
    """Soft clay: balls (centre, radius) that melt together."""
    mb = D.metaballs.new('mb')
    mb.resolution = mb.render_resolution = res
    mb.threshold = threshold
    for p in parts:
        e = mb.elements.new()
        e.co = p[0]
        e.radius = p[1]
        if len(p) > 2:
            e.type = 'ELLIPSOID'
            e.size_x, e.size_y, e.size_z = p[2]
    o = D.objects.new('mb%d' % len(D.objects), mb)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = D.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    D.objects.remove(o)
    return subsurf(add(me, m, **k), 1)


def light(loc, size, power, color='#ffffff'):
    l = D.lights.new('l', 'AREA')
    l.shape = 'DISK'
    l.size = size
    l.energy = power
    l.color = hexc(color)[:3]
    o = D.objects.new('l', l)
    o.location = loc
    o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)


def extent():
    """Corners of everything visible, in the picture."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in bpy.context.scene.objects:
        if o.type not in ('MESH', 'CURVE') or o.hide_render:
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        for v in me.vertices:
            w = o.matrix_world @ v.co
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
        e.to_mesh_clear()
    return lo, hi


def render(path, size=256, tilt=(16, -24, 0), samples=48, margin=1.04, fit=True, scene=False):
    sc = bpy.context.scene
    root.rotation_euler = (Euler((math.radians(tilt[0]), 0, 0)).to_matrix() @ Euler((0, math.radians(tilt[1]), 0)).to_matrix() @ Euler((0, 0, math.radians(tilt[2]))).to_matrix()).to_euler()
    if fit:
        lo, hi = extent()
        s = 2 / max(hi.x - lo.x, hi.y - lo.y)
        root.scale = (s,) * 3
        root.location = -(lo + hi) / 2 * s
    cam = D.cameras.new('c')
    cam.type = 'ORTHO'
    cam.ortho_scale = 2 * margin
    co = D.objects.new('c', cam)
    co.location = (0, 0, 12)
    sc.collection.objects.link(co)
    sc.camera = co
    # A big soft lamp top left, a rim behind, and a warm one from below so shadows keep their colour
    if scene:
        # A low lamp for long shadows, and a darker room
        light((-4, 4.6, 4.2), 1.5, 820, '#fff3df')
        light((4.5, -1, 3), 3, 130, '#d8f0ff')
        light((0, 6, 2), 2, 90, '#ffffff')
    else:
        light((-3.2, 4.2, 4.5), 3.2, 330, '#fff8ee')
        light((4.5, 1.5, 3), 2.5, 80, '#dfeaff')
        light((2.5, 4, -4), 2.5, 380, '#ffffff')
        light((0, -4, 3), 4, 35, '#ffe2c4')
    w = D.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.9, .95, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .32 if scene else .5
    sc.world = w
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.render.film_transparent = not scene
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
