"""One function per icon; those with a figure are in people.py. Returns the tilt, if it needs another one than usual."""
from math import cos, sin, pi, tau, radians
from kit import *
from kit import _mesh as kit_mesh

INK = '#28463d'
WHITE = '#fbfaf5'
TENNIS = '#c4e01e'


def tennis_ball(r, loc, color=TENNIS, seam=WHITE, parent=None):
    g = group(loc, (20, 30, 10), parent=parent)
    ball(r, mat(color, rough=.8, coat=0, soft=.25), parent=g)
    pts = []
    for i in range(48):
        t = i * tau / 48
        pts.append(tuple(Vector((.72 * cos(t) + .28 * cos(3 * t), .72 * sin(t) - .28 * sin(3 * t), .898 * sin(2 * t))) * r))
    tube(pts, r * .055, mat(seam, rough=.7, coat=0), closed=True, parent=g)


def handle(length, r, m, loc=(0, 0, 0), wraps=7, parent=None, cap=None):
    """A grip with tape around it, hanging down from loc."""
    g = group(loc, parent=parent)
    cyl(r, length, m, (0, -length / 2, 0), (90, 0, 0), r=r * .4, parent=g)
    for i in range(wraps):
        y = -length * (i + .6) / (wraps + .3)
        ring(r * 1.0, r * .13, m, (0, y, 0), (82, 12, 0), parent=g)
    cyl(r * 1.18, r * .7, cap or m, (0, -length, 0), (90, 0, 0), r=r * .25, parent=g)
    return g


def padel():
    g = group((-.25, .1, 0), (0, 0, -38))
    shape = ellipse(.82, .9, 0, .55, 40, -48, 228)
    shape = shape + [(-.16, -.62), (.16, -.62)]
    holes = [ellipse(.062, .062, x * .25 + (.125 if y % 2 else 0), .45 + y * .22, 14) for y in range(-1, 4) for x in range(-2, 3) if (x * .25 + (.125 if y % 2 else 0)) ** 2 / .3 + (.22 * y - .12) ** 2 / .32 < .78]
    plate(shape, .34, mat('#0c7a5c'), r=.1, parent=g)
    inner = ellipse(.66, .73, 0, .56, 48)
    for z in (.175, -.175):
        plate(inner, .06, mat('#2fd6a3'), r=.025, holes=holes, loc=(0, 0, z), parent=g)
    for s in (-1, 1):
        rod((s * .44, -.02, .13), (s * .1, -.55, .13), .05, '#f5c433', parent=g)
    handle(.95, .145, rubber(INK), (0, -.55, 0), parent=g, cap=mat('#f5c433'))
    tennis_ball(.36, (.78, -.72, .35))


def gym():
    g = group(rot=(0, 0, 32))
    cyl(.13, 1.5, metal(), rot=(0, 90, 0), r=.03, parent=g)
    for i in range(9):
        ring(.13, .016, metal('#aab6bd', .35), (-.32 + i * .08, 0, 0), (0, 90, 0), parent=g)
    for s in (-1, 1):
        cyl(.66, .3, '#6a45e0', (s * .62, 0, 0), (0, 90, 0), r=.09, parent=g)
        cyl(.5, .28, '#8f6bff', (s * .92, 0, 0), (0, 90, 0), r=.09, parent=g)
        cyl(.3, .1, '#f5c433', (s * 1.08, 0, 0), (0, 90, 0), r=.04, parent=g)
        cyl(.14, .22, metal(), (s * 1.12, 0, 0), (0, 90, 0), r=.05, parent=g)
    return (18, -38, 0)


def shoe(upper, dark, accent, high=0, outsole=True, parent=None):
    """A running shoe with its toe to the right."""
    g = group(parent=parent)
    W = mat(WHITE)
    # x, bottom, top, half width, sideways
    S = [(-1.18, .0, .55, .16), (-1.12, 0, .86 + high, .27), (-.9, 0, .98 + high, .34), (-.55, 0, .88 + high, .35), (-.25, 0, .8 + high * .6, .37), (.1, 0, .69, .42), (.5, 0, .52, .46), (.85, 0, .41, .45), (1.1, 0, .32, .36), (1.24, .02, .22, .2)]
    loft([((x, (b + t) / 2, 0), (0, (t - b) / 2, 0), (0, 0, w)) for x, b, t, w in S], upper, power=2.5, parent=g)
    # Opening with a soft collar
    top = [(-1.0, .97 + high, .0), (-.86, 1.0 + high, .2), (-.55, .92 + high, .25), (-.28, .86 + high * .7, .17), (-.18, .84 + high * .6, 0), (-.28, .86 + high * .7, -.17), (-.55, .92 + high, -.25), (-.86, 1.0 + high, -.2)]
    tube(top, .085, dark, closed=True, parent=g)
    loft([((-.58, .9 + high, 0), (.36, -.04, 0), (0, 0, .19)), ((-.58, .99 + high, 0), (.34, -.04, 0), (0, 0, .17))], cloth('#12261f'), parent=g)
    # Tongue, laces
    loft([((.18, .68, 0), (.03, .05, 0), (0, 0, .2)), ((-.12, .9 + high * .5, 0), (.04, .06, 0), (0, 0, .22)), ((-.27, 1.1 + high, 0), (.05, .03, 0), (0, 0, .2))], accent, parent=g)
    for i in range(4):
        x = -.16 + i * .17
        y = .9 - i * .085 + (high * (.55 - i * .2) if high and i < 3 else 0)
        tube([(x - .03, y - .15, .37), (x, y - .01, .22), (x + .02, y + .05, 0), (x, y - .01, -.22), (x - .03, y - .15, -.37)], .042, W, parent=g)
    # Two slanted stripes on both sides
    for s in (-1, 1):
        for x in (-.5, -.28):
            tube([(x - .1, .36, s * .39), (x + .03, .55, s * .385), (x + .12, .7, s * .34)], .055, W, parent=g)
    # Heel tab and sole
    loft([((-1.17, .3, 0), (.06, 0, 0), (0, 0, .2)), ((-1.16, .6, 0), (.07, 0, 0), (0, 0, .24)), ((-1.1, .9 + high, 0), (.06, 0, 0), (0, 0, .16))], dark, parent=g)
    if outsole:
        foot = [(-1.3, .12), (-1.24, .3), (-.95, .4), (-.5, .38), (0, .42), (.5, .5), (.9, .5), (1.2, .38), (1.38, .12), (1.38, -.12), (1.2, -.38), (.9, -.5), (.5, -.5), (0, -.42), (-.5, -.38), (-.95, -.4), (-1.24, -.3), (-1.3, -.12)]
        plate(foot, .3, W, r=.11, smooth=True, loc=(0, -.03, 0), rot=(90, 0, 0), parent=g)
        plate(foot, .14, accent, r=.06, smooth=True, loc=(0, -.2, 0), rot=(90, 0, 0), parent=g)
    return g


def wheel(r, loc, tyre=INK, width=.075, spokes=12, rim=None, parent=None):
    g = group(loc, parent=parent)
    ring(r, width, rubber(tyre), parent=g)
    ring(r - width * 1.25, width * .45, rim or metal(), parent=g)
    for i in range(spokes):
        a = i * tau / spokes
        rod((.06 * cos(a + .5), .06 * sin(a + .5), 0), ((r - width) * cos(a), (r - width) * sin(a), 0), .018, metal(), caps=False, parent=g)
    cyl(.075, .2, metal(), r=.03, parent=g)
    return g


def bike(color, accent, tyre=.075, bars='drop', parent=None):
    g = group(parent=parent)
    M = mat(color)
    K = rubber(INK)
    a, b = (-.95, 0, 0), (.95, 0, 0)
    for p in (a, b):
        wheel(.62, p, width=tyre, spokes=10, parent=g)
    bb, seat, head, headlow = (-.12, -.02, 0), (-.4, .82, 0), (.52, .88, 0), (.58, .68, 0)
    for p, q, r in ((bb, seat, .09), (seat, head, .09), (bb, headlow, .115), (head, headlow, .11)):
        rod(p, q, r, M, parent=g)
    for s in (-1, 1):
        rod((-.95, 0, s * .1), (-.12, -.02, s * .07), .038, M, parent=g)
        rod((-.95, 0, s * .1), (-.37, .74, s * .05), .034, M, parent=g)
        tube([(.58, .68, s * .07), (.74, .42, s * .1), (.95, 0, s * .1)], .042, accent, parent=g)
    rod(seat, (-.47, 1.06, 0), .04, metal(), parent=g)
    loft([((-.78, 1.13, 0), (0, .05, 0), (0, 0, .1)), ((-.68, 1.13, 0), (0, .07, 0), (0, 0, .16)), ((-.48, 1.11, 0), (0, .06, 0), (0, 0, .09)), ((-.2, 1.1, 0), (0, .04, 0), (0, 0, .045))], K, parent=g)
    rod(head, (.48, 1.02, 0), .045, metal(), parent=g)
    if bars == 'drop':
        rod((.48, 1.02, 0), (.62, 1.06, 0), .045, K, parent=g)
        rod((.62, 1.06, -.3), (.62, 1.06, .3), .045, K, parent=g)
        for s in (-1, 1):
            tube([(.62, 1.06, s * .3), (.82, 1.06, s * .32), (.93, .94, s * .33), (.86, .8, s * .34), (.68, .78, s * .35)], .05, K, parent=g)
    else:
        rod((.48, 1.02, 0), (.56, 1.14, 0), .05, K, parent=g)
        tube([(.48, 1.18, -.5), (.56, 1.14, -.2), (.56, 1.14, .2), (.48, 1.18, .5)], .04, metal(), parent=g)
        for s in (-1, 1):
            rod((.49, 1.175, s * .36), (.465, 1.19, s * .6), .062, accent, parent=g)
    cyl(.2, .05, metal('#c9d2d6'), (-.12, -.02, .11), r=.015, parent=g)
    cyl(.1, .06, accent, (-.12, -.02, .13), r=.02, parent=g)
    for s in (1, -1):
        e = (-.12 + s * .1, -.02 - s * .26, s * .15)
        rod((-.12, -.02, s * .15), e, .032, INK, parent=g)
        box((.2, .05, .16), INK, (e[0], e[1], s * .25), r=.02, parent=g)
    return g


def cycling():
    bike('#ffb31a', mat('#ff5a2e'), tyre=.095)
    return (14, -30, 0)


def basket_ball(r, loc, color='#ff7a2e', seam='#3a1a0c', parent=None):
    g = group(loc, (18, 24, 20), parent=parent)
    ball(r, mat(color, rough=.5, coat=.25), parent=g)
    S = mat(seam, rough=.6, coat=0)
    t = r * .028
    ring(r, t, S, parent=g)
    ring(r, t, S, rot=(0, 90, 0), parent=g)
    for s in (-1, 1):
        pts = []
        for i in range(32):
            a = i * tau / 32
            v = Vector((s * (.62 - .12 * cos(2 * a)), .78 * cos(a), .78 * sin(a)))
            pts.append(tuple(v.normalized() * r))
        tube(pts, t, S, closed=True, parent=g)


def cake():
    """A slice with its point towards you."""
    g = group()
    def wedge(y, h, m, grow=0, r=.05):
        a = radians(24)
        L = 2 + grow
        arc = [(L * cos(t), L * sin(t)) for t in [(-a + 2 * a * i / 16) for i in range(17)]]
        plate(rounded([(-.02 - grow, 0)], 0) * 0 + [(-grow * 1.5, 0)] + arc, h, m, r=r, loc=(0, y, 0), rot=(-90, 0, 0), parent=g)
    sponge, cream = mat('#ffcf85', rough=.8, coat=0, soft=.3), mat('#fff3ea', rough=.35, soft=.3)
    berry = mat('#e83a78', soft=.25)
    wedge(.17, .34, sponge)
    wedge(.4, .16, cream, .02, .07)
    wedge(.63, .34, sponge)
    wedge(.9, .24, berry, .05, .1)
    a = radians(24)
    for s in (-1, 1):
        for d, L in ((.35, .2), (.62, .38), (.9, .24), (1.2, .44), (1.5, .26), (1.78, .36)):
            x, z = d * cos(a), -s * d * sin(a)
            n = (-.0, -s * .03)
            rod((x, .86, z + n[1]), (x, .86 - L, z + n[1]), .11, berry, parent=g)
    for t in (-.3, -.1, .1, .3):
        lathe([(0, 0), (.17, 0), (.19, .08), (.12, .17), (.13, .2), (.06, .28), (0, .34)], cream, loc=(1.78 * cos(t), 1.0, 1.78 * sin(t)), parent=g)
    lathe([(0, 0), (.3, 0), (.33, .1), (.22, .2), (.14, .24)], cream, loc=(.95, 1.0, 0), parent=g)
    ball(.3, mat('#e3122f', rough=.12, coat=1), (.95, 1.36, 0), parent=g)
    tube([(.95, 1.6, 0), (.98, 1.85, .0), (1.12, 2.05, 0)], .03, '#3f7a2c', parent=g)
    return (24, 128, 0)


def app():
    """The app icon: our tally mark on a die, next to a red pawn, on the squares of a board game.

    What matters stays inside the circle that Android may cut out.
    """
    scene = group((0, 0, 0))
    G = [mat(c, rough=.55, coat=.15) for c in ('#058a58', '#07965f')]
    for i in range(-7, 8):
        for j in range(-7, 8):
            box((1.5, .22, 1.5), G[(i + j) % 2], (i * 1.5, -1.15, j * 1.5), r=.015, parent=scene)
    W = mat('#fffdf7', rough=.12, coat=1, soft=.12)
    d = group((-.42, -.02, -.1), (0, 20, 0), parent=scene)
    s = 1.0
    box((2 * s, 2 * s, 2 * s), W, r=.3, parent=d)
    K, Y, P = mat('#06603f', rough=.25), mat('#ffb800', rough=.12, coat=1, glow=.1), mat('#06603f', rough=.25)
    for i, x in enumerate((-.57, -.19, .19, .57)):
        rod((x, .62, s), (x, -.62, s), .135, K, parent=d)
    rod((-.8, -.36, s + .1), (.74, .33, s + .1), .165, Y, parent=d)
    for x, z in ((-.5, -.5), (.5, .5), (0, 0), (.5, -.5), (-.5, .5)):
        ball(.19, P, (x, s, z), scale=(1, .28, 1), parent=d)
    for y, z in ((.45, -.45), (0, 0), (-.45, .45)):
        for x in (-s, s):
            ball(.19, P, (x, y, z), scale=(.28, 1, 1), parent=d)
    red = mat('#f5123c', rough=.1, coat=1, glow=.08)
    g = group((1.44, -1.04, .98), parent=scene)
    lathe([(0, 0), (.56, 0), (.6, .1), (.56, .22), (.42, .32), (.3, .55), (.215, .95), (.2, 1.12), (.36, 1.18), (.38, 1.26), (.33, 1.33), (0, 1.33)], red, parent=g)
    ball(.4, red, (0, 1.62, 0), parent=g)


def racket(frame, accent, head=(.72, .92), neck=.55, grip=INK, strings='#e3ebe8', parent=None, step=.21):
    """Strung racket with its head around the origin and the grip below."""
    g = group(parent=parent)
    rx, ry = head
    M = mat(frame)
    tube(ellipse(rx, ry, n=40), .11, M, closed=True, parent=g)
    tube(ellipse(rx, ry, n=14, a0=50, a1=130), .124, accent, parent=g)
    S = mat(strings, rough=.4)
    n = int(rx / step)
    for i in range(-n, n + 1):
        x = i * step
        y = ry * (1 - (x / rx) ** 2) ** .5
        rod((x, -y, 0), (x, y, 0), .026, S, caps=False, parent=g)
    n = int(ry / step)
    for i in range(-n, n + 1):
        y = i * step
        x = rx * (1 - (y / ry) ** 2) ** .5
        rod((-x, y, 0), (x, y, 0), .026, S, caps=False, parent=g)
    end = -ry - neck
    for s in (-1, 1):
        tube([(s * rx * .6, -ry * .8, 0), (s * .2, -ry - neck * .5, 0), (s * .04, end, 0)], .09, M, parent=g)
    handle(.85, .145, rubber(grip), (0, end, 0), parent=g, cap=as_mat(accent))
    return g


def tennis():
    g = group((-.15, .2, 0), (0, 0, -38))
    racket('#ff5a2e', '#ffc62e', parent=g)
    tennis_ball(.4, (.82, -.82, .3))


def squash():
    g = group((-.1, .2, 0), (0, 0, 35))
    racket('#2f7df0', '#ffc62e', head=(.66, .84), neck=.75, parent=g)
    b = group((-.72, -.9, .3), (0, 0, 0), 1.25)
    ball(.3, mat('#26343f', rough=.45, coat=.3), parent=b)
    for s in (-1, 1):
        ball(.05, '#ffd429', (s * .07, .14, .255), parent=b)


def badminton():
    """A shuttlecock."""
    g = group(rot=(0, 0, -34))
    W = mat('#d3e6f7', rough=.5, coat=.1, soft=.25)
    for i in range(14):
        a = i * tau / 14
        f = group(rot=(0, math.degrees(a), 0), parent=g)
        h = group((0, 0, .2), (19, 0, 0), parent=f)
        rod((0, 0, 0), (0, 1.5, 0), .024, mat('#e9e4d4'), parent=h)
        plate(rounded([(-.07, .62), (.07, .62), (.21, 1.35), (.1, 1.62), (-.1, 1.62), (-.21, 1.35)], .08), .03, W, r=.012, rot=(0, 12, 0), parent=h)
    for y, r in ((.45, .365), (.75, .47)):
        ring(r, .05, '#19b886', (0, y, 0), (90, 0, 0), parent=g)
    lathe([(0, -.42), (.16, -.4), (.28, -.3), (.335, -.14), (.34, .1), (.3, .14), (0, .14)], mat('#fffaf0', rough=.5, coat=.2), parent=g)
    cyl(.35, .13, '#ff4d5e', (0, .06, 0), (90, 0, 0), r=.04, parent=g)
    return (-24, -18, 0)


def table_tennis():
    g = group((-.05, .1, 0), (0, 0, -36))
    face = ellipse(.85, .85, 0, .5, 44, -58, 238) + [(-.2, -.42), (.2, -.42)]
    plate(face, .14, mat('#e8b878', rough=.5), r=.03, parent=g)
    plate(ellipse(.845, .845, 0, .5, 44, -46, 226), .1, mat('#f2283f', rough=.45, coat=.3), r=.03, loc=(0, 0, .11), parent=g)
    plate(ellipse(.845, .845, 0, .5, 44, -46, 226), .1, mat(INK), r=.03, loc=(0, 0, -.11), parent=g)
    box((.36, .95, .28), mat('#c98742', rough=.45), (0, -.78, 0), r=.13, parent=g)
    box((.1, .9, .3), mat('#f4cf95', rough=.45), (0, -.78, 0), r=.03, parent=g)
    ball(.3, mat('#ffffff', rough=.35), (.86, -.72, .3))


def _solid_ball(r, faces_color, seam, loc=(0, 0, 0)):
    """A football: the twelve black and twenty white patches of a truncated icosahedron, puffed up."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
    vs = [v.co.copy().normalized() for v in bm.verts]
    edges = [(e.verts[0].index, e.verts[1].index) for e in bm.edges]
    tris = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    g = group(loc, (12, 20, 8))
    ball(r * .965, mat(seam, rough=.7, coat=0), parent=g)
    P = lambda a, b: vs[a] * (2 / 3) + vs[b] / 3
    pent = []
    for i, v in enumerate(vs):
        ps = [P(i, b if a == i else a) for a, b in edges if i in (a, b)]
        pent.append((v, ps))
    hexes = []
    for t in tris:
        ps = [P(a, b) for a in t for b in t if a != b]
        hexes.append((sum((vs[i] for i in t), Vector()).normalized(), ps))
    for group_, c in ((pent, faces_color[0]), (hexes, faces_color[1])):
        for n, ps in group_:
            mid = sum(ps, Vector()) / len(ps)
            u = (ps[0] - mid).normalized()
            w = n.cross(u)
            ps = sorted(ps, key=lambda p: math.atan2((p - mid).dot(w), (p - mid).dot(u)))
            bm = bmesh.new()
            f = bm.faces.new([bm.verts.new(mid + (p - mid) * .955) for p in ps])
            f.normal_update()
            bmesh.ops.triangulate(bm, faces=[f])
            bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=7, use_grid_fill=True)
            top = max((v.co - mid).length for v in bm.verts)
            for v in bm.verts:
                v.co = v.co.normalized() * r
            me = D.meshes.new('p')
            bm.to_mesh(me)
            bm.free()
            o = add(me, c, parent=g)
            s = o.modifiers.new('s', 'SOLIDIFY')
            s.thickness = r * .07
            s.offset = 0
            bevel(o, r * .025, 3, 40)


def football():
    _solid_ball(1, (mat(INK), mat('#ffffff', rough=.3)), '#9fb0a8')


def basketball():
    basket_ball(1, (0, 0, 0))


def volleyball():
    """Six sides of three curved strips each."""
    g = group(rot=(14, 30, 12))
    ball(.95, mat('#8d99a6', rough=.7, coat=0), parent=g)
    colors = ['#ffc62e', '#2b7cf0', '#ffffff']
    sides = [((1, 0, 0), (0, 1, 0)), ((-1, 0, 0), (0, 1, 0)), ((0, 1, 0), (0, 0, 1)), ((0, -1, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0)), ((0, 0, -1), (1, 0, 0))]
    for n, u in sides:
        n, u = Vector(n), Vector(u)
        w = n.cross(u)
        for k in range(3):
            bm = bmesh.new()
            N, K = 20, 7
            e = .025
            grid = []
            for i in range(N + 1):
                row = []
                for j in range(K + 1):
                    x = (-1 + e) + (2 - 2 * e) * i / N
                    y = -1 + 2 / 3 * k + e + (2 / 3 - 2 * e) * j / K
                    row.append(bm.verts.new((n + u * math.tan(x * pi / 4) + w * math.tan(y * pi / 4)).normalized()))
                grid.append(row)
            for i in range(N):
                for j in range(K):
                    bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
            o = add(kit_mesh(bm), mat(colors[k], rough=.35), parent=g)
            s = o.modifiers.new('s', 'SOLIDIFY')
            s.thickness = .07
            s.offset = 0
            bevel(o, .025, 3, 40)


def hockey():
    g = group((0, 0, 0), (0, 0, -24))
    path = [(0, 1.75, 0), (0, .9, 0), (0, 0, 0), (-.02, -.75, 0), (-.16, -1.12, 0), (-.47, -1.27, 0), (-.78, -1.12, 0), (-.88, -.86, 0)]
    def stick(pts, w, d, m, grow=0):
        sec = []
        for i, p in enumerate(pts):
            a, b = Vector(pts[max(i - 1, 0)]), Vector(pts[min(i + 1, len(pts) - 1)])
            t = (b - a).normalized()
            side = Vector((t.y, -t.x, 0))
            k = 1.25 if i >= 4 else 1
            sec.append((p, side * w * k, (0, 0, d)))
        return loft(sec, m, power=3, parent=g)
    stick(path, .17, .13, mat('#ff5a2e'))
    stick([(0, -.05, 0), (0, -.15, 0), (-.01, -.45, 0), (-.015, -.55, 0)], .185, .145, mat('#ffc62e'))
    handle(.95, .18, rubber(INK), (0, 1.75, 0), wraps=7, parent=g)
    ball(.42, mat('#ffffff', rough=.3), (.75, -.95, .2))


def paddle(length, blade, shaft, double=False, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    g = group(loc, rot, parent=parent)
    rod((0, -length / 2, 0), (0, length / 2, 0), .055, shaft, parent=g)
    ends = (-1, 1) if double else (-1,)
    for s in ends:
        pts = [(-.07, 0), (-.2, .25), (-.24, .6), (-.12, .8), (.12, .8), (.24, .6), (.2, .25), (.07, 0)]
        plate([(x, s * y) for x, y in pts], .1, blade, r=.045, smooth=True, loc=(0, s * length / 2 - s * .1, 0), parent=g)
    if not double:
        rod((-.2, length / 2, 0), (.2, length / 2, 0), .075, blade, parent=g)
    return g


def hull(color, length=1.5, w=.38, h=.32, rise=.3, power=2, parent=None, **k):
    sec = []
    for i in range(13):
        t = -1 + i / 6
        f = max(1 - abs(t) ** 2.4, .012)
        sec.append(((t * length, abs(t) ** 3 * rise, 0), (0, h * f ** .8, 0), (0, 0, w * f)))
    return loft(sec, color, power=power, parent=parent, **k)


def ski(color, accent, length=3.1, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Points up, its top side towards you."""
    g = group(loc, rot, parent=parent)
    sec = []
    for i in range(17):
        t = i / 16
        y = -length / 2 + t * length
        z = .9 * max(0, t - .84) ** 1.2 * 2.2
        w = .17 - .035 * sin(pi * min(t / .84, 1))
        if t > .88:
            w *= max(1 - ((t - .88) / .125) ** 2, .05) ** .5
        sec.append(((0, y, z), (w, 0, 0), (0, 0, .04)))
    loft(sec, color, power=4, parent=g)
    box((.2, .45, .03), accent, (0, length * .22, .05), r=.012, parent=g)
    box((.2, .12, .03), accent, (0, length * -.36, .05), r=.012, parent=g)
    for y, h in ((.18, .2), (-.42, .26)):
        box((.24, .26, h), INK, (0, y - .1, h / 2 + .03), r=.06, parent=g)
    box((.1, .5, .07), metal(), (0, -.22, .07), r=.02, parent=g)
    return g


def pole(color, length=2.6, **k):
    g = group(**k)
    rod((0, -length / 2, 0), (0, length / 2, 0), .04, metal(), parent=g)
    cyl(.07, .5, rubber(INK), (0, length / 2 - .2, 0), (90, 0, 0), r=.03, parent=g)
    ball(.085, color, (0, length / 2 + .07, 0), parent=g)
    ring(.16, .03, color, (0, -length / 2 + .2, 0), (90, 0, 0), parent=g)
    for a in (0, 90):
        rod((-.16 * cos(radians(a)), -length / 2 + .2, -.16 * sin(radians(a))), (.16 * cos(radians(a)), -length / 2 + .2, .16 * sin(radians(a))), .02, color, parent=g)
    return g


def skate_boot(color, dark, parent, laces='#ffffff'):
    """High boot with the toe to the right."""
    g = group(parent=parent)
    M = mat(color, rough=.3)
    W = as_mat(laces)
    S = [((.98, .2, 0), .08, .16, 0), ((.9, .25, 0), .24, .3, 0), ((.62, .3, 0), .3, .37, 0), ((.25, .4, 0), .4, .36, 12), ((-.12, .58, 0), .5, .34, 38), ((-.3, .88, 0), .47, .33, 68), ((-.34, 1.2, 0), .43, .33, 84), ((-.36, 1.5, 0), .45, .35, 90)]
    sec = []
    for c, h, w, a in S:
        t = radians(a)
        sec.append((c, (-sin(t) * h, cos(t) * h, 0), (0, 0, w)))
    loft(sec, M, power=2.3, parent=g)
    loft([((-.34, .03, 0), (.46, 0, 0), (0, 0, .3)), ((-.34, .15, 0), (.5, 0, 0), (0, 0, .35)), ((-.34, .5, 0), (.5, 0, 0), (0, 0, .35)), ((-.34, 1.0, 0), (.47, 0, 0), (0, 0, .335)), ((-.355, 1.35, 0), (.45, 0, 0), (0, 0, .34)), ((-.36, 1.5, 0), (.44, 0, 0), (0, 0, .34))], M, parent=g)
    tube([(-.36 + .45 * cos(t), 1.5 + .05 * cos(t), .35 * sin(t)) for t in [i * tau / 12 for i in range(12)]], .085, dark, closed=True, parent=g)
    loft([((-.36, 1.5, 0), (.4, 0, 0), (0, 0, .3)), ((-.36, 1.53, 0), (.38, 0, 0), (0, 0, .28))], cloth(INK), parent=g)
    for i, (x, y) in enumerate(((.4, .68), (.24, .83), (.13, 1.02), (.1, 1.22), (.1, 1.4))):
        tube([(x - .12, y - .1, .31), (x, y, .17), (x + .02, y + .03, 0), (x, y, -.17), (x - .12, y - .1, -.31)], .036, W, parent=g)
    foot = [(-.86, .14), (-.78, .3), (-.3, .34), (.3, .36), (.8, .32), (1.08, .12), (1.08, -.12), (.8, -.32), (.3, -.36), (-.3, -.34), (-.78, -.3), (-.86, -.14)]
    plate(foot, .15, dark, r=.06, smooth=True, loc=(0, -.0, 0), rot=(90, 0, 0), parent=g)
    return g


def ice_skating():
    g = group()
    skate_boot('#eef5fb', mat('#2b8cf0'), g, '#2b8cf0')
    for x in (-.5, .6):
        box((.16, .34, .14), '#38a8f5', (x, -.2, 0), r=.05, parent=g)
    blade = [(-.95, -.35), (1.0, -.35), (1.2, -.28), (1.32, -.1), (1.42, -.14), (1.38, -.38), (1.2, -.55), (-.95, -.55)]
    plate(rounded(blade, .06), .09, metal(), r=.02, parent=g)
    return (14, -30, 0)


def road_skating():
    g = group()
    skate_boot('#ff5a2e', mat(INK), g)
    plate(rounded([(-.9, -.08), (.98, -.08), (.85, -.4), (-.78, -.4)], .06), .34, '#ffc62e', r=.05, parent=g)
    for i in range(4):
        x = -.84 + i * .57
        cyl(.27, .2, mat('#2ec8ff', rough=.2, coat=1), (x, -.5, 0), r=.09, parent=g)
        cyl(.13, .26, '#ffffff', (x, -.5, 0), r=.03, parent=g)
        cyl(.05, .4, metal(), (x, -.5, 0), r=.02, parent=g)
    return (14, -30, 0)


def boxing():
    g = group(rot=(0, 0, 14))
    R, D_ = mat('#f2283f', rough=.22, coat=1), mat('#c4142c', rough=.25, coat=1)
    S = [((0, -.62, 0), .44, .38), ((0, -.35, 0), .46, .4), ((.02, -.05, .02), .6, .5), ((.05, .35, .05), .76, .6), ((.05, .75, .08), .76, .62), ((.02, 1.08, .05), .6, .52), ((0, 1.27, 0), .32, .3)]
    loft([(c, (a, 0, 0), (0, 0, b)) for c, a, b in S], R, power=2.4, parent=g)
    # Folded fingers and the thumb
    loft([((.1, .18, .46), (.52, 0, 0), (0, .08, .12)), ((.1, .42, .62), (.62, 0, 0), (0, .05, .2)), ((.08, .72, .62), (.62, 0, 0), (0, -.05, .22)), ((.05, .98, .44), (.48, 0, 0), (0, -.1, .16))], R, power=2.4, parent=g)
    tube([(-.52, -.12, .2), (-.74, .2, .38), (-.66, .55, .58), (-.38, .72, .74)], .235, D_, radii=[1, 1.2, 1.2, 1.05], parent=g)
    cyl(.5, .5, '#ffffff', (0, -.86, 0), (90, 0, 0), r=.1, parent=g, scale=(1, .88, 1))
    for y in (-.72, -1.0):
        ring(.5, .035, D_, (0, y, 0), (90, 0, 0), (1, .88, 1), parent=g)
    plate(rounded([(-.24, -.12), (.24, -.12), (.24, .12), (-.24, .12)], .05), .08, '#ffc62e', r=.025, loc=(0, -.86, .44), parent=g)
    return (10, 24, 0)


def golf():
    G, L = mat('#35b34a', rough=.7, coat=.1), mat('#6fd65a', rough=.7, coat=.1)
    lathe([(0, -.35), (1.1, -.35), (1.35, -.2), (1.38, 0), (1.2, .1), (0, .12)], G)
    b = lathe([(0, .0), (.98, .0), (1.02, .12), (.9, .18), (0, .2)], L, scale=(1, 1, .85))
    cyl(.2, .03, rubber('#14351d'), (-.2, .205, 0), (90, 0, 0), r=.01)
    ring(.2, .025, '#ffffff', (-.2, .205, 0), (90, 0, 0))
    rod((-.2, .2, 0), (-.2, 2.35, 0), .045, '#ffffff')
    sec = []
    for i in range(9):
        t = i / 8
        sec.append(((-.17 + t * 1.1, 1.98 - t * .05, .13 * sin(t * 5)), (0, .36 * (1 - t * .55), 0), (0, 0, .03)))
    loft(sec, '#f2283f', power=5)
    g = group((.55, .42, .5))
    ball(.24, mat('#ffffff', rough=.3), parent=g)
    for i in range(70):
        y = 1 - 2 * (i + .5) / 70
        a = i * 2.39996
        q = (1 - y * y) ** .5
        v = Vector((q * cos(a), y, q * sin(a)))
        ball(.022, mat('#c9d3d8'), tuple(v * .234), parent=g)
    return (26, -14, 0)


def star(R, r, n=5):
    return [((R if i % 2 == 0 else r) * cos(pi / 2 + i * pi / n), (R if i % 2 == 0 else r) * sin(pi / 2 + i * pi / n)) for i in range(2 * n)]


GOLD = dict(rough=.25, metal=.55, coat=1)


def other():
    """A medal."""
    for s, c in ((1, '#2b7cf0'), (-1, '#f2283f')):
        g = group((0, .1, -.05 * s), (0, 0, s * 24))
        box((.46, 1.5, .09), mat(c, rough=.5, coat=.2), (0, .78, 0), r=.03, parent=g)
        box((.13, 1.5, .1), mat('#ffffff', rough=.5), (0, .78, 0), r=.03, parent=g)
    cyl(.8, .24, mat('#ffbe1f', **GOLD), (0, -.52, .1), r=.08)
    ring(.68, .07, mat('#ffd75a', **GOLD), (0, -.52, .22))
    plate(rounded(star(.47, .21), .04), .16, mat('#fff0a8', **GOLD), r=.05, loc=(0, -.51, .24))
    ring(.12, .05, mat('#ffbe1f', **GOLD), (0, .36, .1))
    return (8, -24, 0)


def fitness():
    """A loaded bar."""
    g = group(rot=(0, 0, 18))
    cyl(.065, 3.3, metal(), rot=(0, 90, 0), r=.03, parent=g)
    for s in (-1, 1):
        for x, r, c in ((.95, .78, '#f2283f'), (1.17, .6, '#2b7cf0'), (1.36, .42, '#ffc62e')):
            cyl(r, .19, c, (s * x, 0, 0), (0, 90, 0), r=.07, parent=g)
            ring(r * .62, .03, c, (s * (x + .1), 0, 0), (0, 90, 0), parent=g)
        cyl(.13, .14, metal(), (s * 1.53, 0, 0), (0, 90, 0), r=.03, parent=g)
    return (14, -42, 0)


def gymnastics():
    """The rings."""
    for s in (-1, 1):
        g = group((s * .74, 0, 0), (0, s * 10, 0))
        box((.2, 1.1, .07), mat('#2b7cf0', rough=.5), (0, 1.3, 0), r=.03, parent=g)
        box((.34, .26, .2), mat('#ffc62e'), (0, .86, 0), r=.06, parent=g)
        ring(.56, .135, mat('#e0954a', rough=.35, coat=.6), (0, .05, 0), parent=g)
    return (8, -12, 0)


def waves():
    """A breaking wave."""
    for i, (c, z) in enumerate((('#1268d8', -.3), ('#2b9bf5', 0), ('#5fd0ff', .3))):
        k = 1 - i * .16
        pts = [(-1.5, -.9), (1.45, -.9), (1.45, -.55), (1.0, -.5), (.45, -.25), (.2, .15), (.32, .55), (.7, .68), (.95, .5), (.98, .28), (1.2, .55), (1.05, .95), (.6, 1.2), (0, 1.1), (-.55, .7), (-1.0, .1), (-1.5, -.35)]
        plate([(x * k + (1 - k) * .1, (y + .9) * k - .9) for x, y in pts], .34, mat(c, rough=.12, coat=1), r=.13, smooth=True, loc=(0, 0, z))
    for x, y, r, z in ((.98, .28, .17, 0), (1.18, .5, .2, 0), (1.15, .82, .2, -.1), (.9, 1.08, .17, -.15), (1.32, .2, .09, .1), (.75, .1, .08, .2)):
        ball(r, mat('#ffffff', rough=.5), (x, y, z))
    return (10, -24, 0)


def peak(x, h, w, z, rock, cap='#ffffff'):
    lathe([(0, 0), (w, 0), (w * .5, h * .5), (w * .04, h)], mat(rock, rough=.7, coat=.1), n=7, smooth=False, loc=(x, -1, z), rot=(0, x * 50, 0))
    lathe([(w * .33, h * .67), (w * .37, h * .62), (w * .05, h * 1.03), (0, h * 1.04)], mat(cap, rough=.5), n=7, smooth=False, loc=(x, -1, z), rot=(0, x * 50, 0))


def mountains():
    peak(-.3, 2.1, 1.05, -.2, '#6d83a8')
    peak(.75, 1.45, .8, .1, '#8ba0c2')
    plate(ellipse(1.6, .95), .22, mat('#4fbf4a', rough=.7, coat=.1), r=.1, loc=(0, -1.05, 0), rot=(90, 0, 0))
    for x, z, s in ((-1.05, .5, .9), (-.65, .72, .75), (.1, .75, .85), (1.15, .5, .7)):
        cyl(.05 * s, .2, mat('#8a5a35'), (x, -.88, z), (90, 0, 0))
        for i in range(3):
            lathe([(.24 * s * (1 - i * .24), 0), (0, .36 * s)], mat('#1f8f4e', rough=.6), loc=(x, -.82 + i * .17 * s, z), smooth=False)
    return (18, -16, 0)


def snow():
    g = group()
    I = mat('#58bdf7', rough=.12, coat=1)
    for i in range(6):
        b = group(rot=(0, 0, i * 60), parent=g)
        rod((0, 0, 0), (0, 1.2, 0), .11, I, parent=b)
        for y, l in ((.5, .3), (.85, .26)):
            for s in (-1, 1):
                rod((0, y, 0), (s * l, y + l * .8, 0), .085, I, parent=b)
        ball(.14, '#ffffff', (0, 1.22, 0), parent=b)
    plate([(.3 * cos(i * pi / 3), .3 * sin(i * pi / 3)) for i in range(6)], .3, mat('#c9efff', rough=.1, coat=1), r=.07, parent=g)
    return (10, -26, 10)


def target():
    for r, c, z in ((1.1, '#f2283f', 0), (.86, '#ffffff', .05), (.62, '#f2283f', .1), (.38, '#ffffff', .15), (.18, '#ffc62e', .2)):
        cyl(r, .22, c, (0, 0, z), r=.05)
    g = group((0, 0, .3), (38, 48, 0))
    rod((0, 0, 0), (0, 0, 1.7), .05, mat('#e0954a'), parent=g)
    for a in (0, 120, 240):
        h = group(rot=(0, 0, a), parent=g)
        plate(rounded([(0, 1.25), (.26, 1.45), (.26, 1.85), (0, 1.68)], .04), .05, '#2b7cf0', r=.02, rot=(90, 0, 0), parent=h)
    return (4, -20, 0)


def horse():
    """A horseshoe."""
    M = mat('#ffbe1f', **GOLD)
    a = [radians(-52 + i * 4.733) for i in range(61)]
    out = [(.98 * cos(t), 1.08 * sin(t)) for t in a]
    inn = [(.56 * cos(t), .66 * sin(t)) for t in a]
    plate(out + inn[::-1], .26, M, r=.07)
    mid = [(.77 * cos(t), .87 * sin(t), .13) for t in a[3:-3:3]]
    tube(mid, .05, mat('#b9770a', rough=.5), caps=True)
    for t in (-28, 2, 32, 62, 118, 148, 178, 208):
        box((.11, .11, .06), metal('#7b858c'), (.77 * cos(radians(t)), .87 * sin(radians(t)), .18), (0, 0, t), r=.02)
    return (12, -26, 8)


def skateboarding():
    g = group(rot=(0, 0, 24))
    sec = []
    for i in range(21):
        t = -1 + i / 10
        w = .4 * (1 if abs(t) < .72 else max(1 - ((abs(t) - .72) / .282) ** 2, .02) ** .5)
        sec.append(((t * 1.5, 2.2 * max(0, abs(t) - .68) ** 1.5, 0), (0, .055, 0), (0, 0, w)))
    loft(sec, mat('#ff5a2e'), power=5, parent=g)
    loft([((c[0] * .985, c[1] + .045, 0), (0, .025, 0), (0, 0, w[2] * .94)) for c, _, w in sec], rubber(INK), power=5, parent=g)
    for s in (-1, 1):
        box((.34, .16, .3), metal(), (s * .85, -.14, 0), r=.05, parent=g)
        rod((s * .85, -.25, -.34), (s * .85, -.25, .34), .05, metal(), parent=g)
        for z in (-.36, .36):
            cyl(.2, .2, mat('#ffc62e'), (s * .85, -.3, z), r=.08, parent=g)
            cyl(.08, .215, metal(), (s * .85, -.3, z), r=.03, parent=g)
    return (-16, -30, 0)
