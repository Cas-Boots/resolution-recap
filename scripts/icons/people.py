"""A little figure that does the sports you cannot recognise by their gear."""
from math import cos, sin, pi, tau, radians
from kit import *
from models import INK, bike, math

SKIN = ('#f6b98d', '#a8683f', '#e59a68', '#7d4a2d')
SHOE = '#ffffff'


def V(p):
    return Vector(p)


def person(head, neck, hip, face, arms, legs, top='#ff5a2e', bottom='#28463d', skin=0, hair='#4a2a1a', shoes=SHOE, style='short', sleeves=True, long=False, feet=None, gear=None, smile=True, size=1, parent=None):
    """Joints in space: arms and legs are (elbow, hand) and (knee, foot), first the figure's left, then its right.

    `face` is where it looks, `feet` where the toes point. style: short, bun, tail, curly, cap or helmet.
    """
    g = group(parent=parent)
    S = mat(SKIN[skin], rough=.45, coat=.15, soft=.35)
    T, B, H = (as_mat(x) for x in (top, bottom, hair))
    neck, hip, head, f = V(neck), V(hip), V(head), V(face).normalized()
    spine = (neck - hip).normalized()
    side = spine.cross(f)
    if side.length < .3:
        side = V((0, 0, 1)) if abs(spine.z) < .9 else V((1, 0, 0))
    side.normalize()
    front = side.cross(spine).normalized()
    L = (neck - hip).length
    # Body: shorts below, shirt above
    loft([(hip - spine * .17, side * .2, front * .16), (hip - spine * .05, side * .29, front * .23), (hip + spine * .12, side * .28, front * .22)], B, parent=g)
    loft([(hip + spine * .05, side * .285, front * .225), (hip + spine * L * .4, side * .29, front * .23), (hip + spine * L * .75, side * .36, front * .25), (hip + spine * L * .95, side * .31, front * .2), (neck + spine * .03, side * .15, front * .13)], T, parent=g)
    rod(neck - spine * .05, head, .13, S, parent=g)
    for s, (elbow, hand) in zip((1, -1), arms):
        sh, elbow, hand = neck - spine * .13 + side * s * .33, V(elbow), V(hand)
        rod(sh, elbow, .115, S, parent=g)
        rod(elbow, hand, .105, S, parent=g)
        ball(.145, S, hand, parent=g)
        if long:
            rod(sh, elbow, .145, T, parent=g)
            rod(elbow, elbow.lerp(hand, .72), .135, T, parent=g)
        elif sleeves:
            rod(sh, sh.lerp(elbow, .55), .15, T, parent=g)
    for i, (s, (knee, foot)) in enumerate(zip((1, -1), legs)):
        hp, knee, foot = hip - spine * .05 + side * s * .16, V(knee), V(foot)
        rod(hp, knee, .145, S, parent=g)
        rod(knee, foot, .125, S, parent=g)
        rod(hp, hp.lerp(knee, 1 if long else .62), .185, B, parent=g)
        if long:
            rod(knee, knee.lerp(foot, .8), .165, B, parent=g)
        d = V((feet[i] if isinstance(feet, list) else feet) if feet else face).normalized()
        shin = (knee - foot).normalized()
        up = (shin - d * shin.dot(d))
        up = up.normalized() if up.length > .2 else V((0, 1, 0))
        w = d.cross(up)
        if shoes:
            loft([(foot - d * .17 - up * .05, up * .1, w * .1), (foot - d * .1 - up * .04, up * .17, w * .15), (foot + d * .12 - up * .07, up * .14, w * .16), (foot + d * .3 - up * .1, up * .1, w * .15), (foot + d * .38 - up * .12, up * .05, w * .08)], shoes, parent=g)
        else:
            loft([(foot - d * .1, up * .1, w * .1), (foot + d * .12, up * .09, w * .12), (foot + d * .28, up * .06, w * .12), (foot + d * .33, up * .03, w * .07)], S, parent=g)
    # Head, in its own directions
    up = head - neck
    up = (up - f * up.dot(f)).normalized()
    w = up.cross(f)
    h = group(parent=g)
    h.matrix_local = Matrix.Translation(head + up * .14) @ Matrix((w, up, f)).transposed().to_4x4()
    R = .46
    ball(R, S, scale=(1, 1.02, .98), parent=h)
    for s in (-1, 1):
        ball(.1, S, (s * R * .98, -.03, 0), scale=(.6, 1, .9), parent=h)
        ball(.055, mat('#2a1a14', rough=.15), (s * .16, .0, R * .935), scale=(1, 1.35, .5), parent=h)
        ball(.07, mat('#ff7d6b', rough=.6, coat=0), (s * .27, -.13, R * .79), (0, s * 32, 0), (1, .7, .25), parent=h)
    if smile:
        tube([(-.1, -.15, R * .925), (0, -.2, R * .9), (.1, -.15, R * .925)], .022, '#8a2f22', parent=h)
    if style == 'helmet':
        C = as_mat(gear or '#ffc62e')
        ball(R * 1.14, C, (0, .14, -.07), scale=(1, .92, 1.02), parent=h)
        tube([(a * .46, .2 - abs(a) * .12, (.25 - a * a * .16) ** .5 - .05) for a in (-1, -.6, -.2, .2, .6, 1)], .05, '#ffffff', parent=h)
        for s in (-1, 1):
            tube([(s * .45, .05, .05), (s * .4, -.28, .16), (0, -.47, .2)], .03, '#28463d', parent=h)
    elif style == 'swim':
        ball(R * 1.06, as_mat(gear or '#f2283f'), (0, .1, -.06), parent=h)
    else:
        ball(R * 1.06, H, (0, .1, -.1), parent=h)
        for x, y, z, r in ((-.2, .36, .2, .2), (.06, .4, .22, .21), (.27, .31, .16, .17)):
            ball(r, H, (x, y, z), parent=h)
        if style == 'bun':
            ball(.24, H, (0, .55, -.22), parent=h)
            ring(.13, .05, gear or '#ffc62e', (0, .42, -.18), (70, 0, 0), parent=h)
        if style == 'tail':
            tube([(0, .22, -.46), (0, .3, -.72), (0, .08, -.95), (0, -.2, -1.0)], .14, H, radii=[.8, 1.2, 1, .4], parent=h)
            ring(.12, .05, gear or '#ffc62e', (0, .25, -.55), (0, 0, 0), parent=h)
        if style == 'curly':
            for i in range(26):
                y = 1 - 1.25 * (i + .5) / 26
                a = i * 2.39996
                q = (1 - y * y) ** .5
                if q * cos(a) > .45 and y < .6:
                    continue
                ball(.17, H, (q * sin(a) * .44, y * .46 + .1, q * cos(a) * .44 - .07), parent=h)
        if style == 'band':
            tube([(.475 * sin(t), .17, .475 * cos(t) - .02) for t in [i * tau / 16 for i in range(16)]], .06, gear or '#ffffff', closed=True, parent=h)
    return g


def water(y=0, w=1.9, d=.8, c='#2b9bf5', top='#6fd0ff'):
    plate(ellipse(w, d), .26, mat(c, rough=.12, coat=1), r=.12, loc=(0, y, 0), rot=(90, 0, 0))
    for i, (x, z, l) in enumerate(((-.9, .45, .4), (.7, .5, .5), (.2, .68, .3), (1.25, .15, .3), (-1.35, .1, .25))):
        tube([(x - l * w / 3, y + .13, z * d / .8), (x, y + .145, z * d / .8 + .03), (x + l * w / 3, y + .13, z * d / .8)], .03, mat(top, rough=.2))


def grass(w=1.9, d=.8, y=0, c='#45bd4b'):
    plate(ellipse(w, d), .24, mat(c, rough=.7, coat=.1), r=.11, loc=(0, y, 0), rot=(90, 0, 0))


def running():
    person((.42, 1.42, 0), (.28, 1.04, 0), (-.08, .16, 0), (.95, 0, .3),
           [((-.28, .62, -.5), (.1, .28, -.62)), ((.1, .5, .52), (.72, .72, .5))][::-1][::-1],
           [((-.38, -.5, -.14), (-1.0, -1.0, -.14)), ((.66, .12, .14), (.52, -.58, .16))],
           top='#ff5a2e', bottom='#2b5fd9', style='band', gear='#ffc62e', hair='#3a2116', shoes='#ffc62e', feet=[(.55, -.85, 0), (.95, .3, 0)])
    for y, z, l in ((.95, 0, .55), (.45, .1, .8), (-.05, 0, .5)):
        tube([(-.85 - l, y, z), (-.85, y, z)], .06, mat('#9fd8ff', rough=.3), radii=[.3, 1])
    return (6, -30, 0)


def yoga():
    """Sitting cross-legged on a mat."""
    plate(rounded([(-1.55, -.75), (1.55, -.75), (1.55, .75), (-1.55, .75)], .2), .16, mat('#9a5cf0', rough=.6, coat=.15), r=.06, loc=(0, -.28, .1), rot=(90, 0, 0))
    person((0, 1.45, 0), (0, 1.06, 0), (0, .1, 0), (0, 0, 1),
           [((.72, .52, .15), (.9, .2, .55)), ((-.72, .52, .15), (-.9, .2, .55))],
           [((.82, -.02, .42), (-.05, -.08, .72)), ((-.82, -.02, .42), (.05, -.08, .62))],
           top='#14b8a6', bottom='#1e4f8f', skin=2, hair='#2b1a14', style='bun', gear='#ff6fb0', shoes=None, long=False, sleeves=False, feet=[(-1, 0, .1), (1, 0, .1)])
    return (16, -16, 0)


def pilates():
    """The teaser: a V of back and legs, on a mat."""
    plate(rounded([(-1.7, -.6), (1.4, -.6), (1.4, .6), (-1.7, .6)], .18), .16, mat('#ff8fbe', rough=.6, coat=.15), r=.06, loc=(0, -.32, 0), rot=(90, 0, 0))
    person((-.98, 1.1, 0), (-.72, .78, 0), (-.1, 0, 0), (1, .25, 0),
           [((-.1, .68, -.34), (.45, .82, -.3)), ((-.1, .68, .34), (.45, .82, .3))],
           [((.62, .55, -.13), (1.3, 1.1, -.12)), ((.62, .55, .13), (1.3, 1.1, .12))],
           top='#7a4df0', bottom='#28326b', skin=0, hair='#c9722e', style='tail', gear='#ffc62e', shoes=None, sleeves=False, feet=(.8, .62, 0))
    return (14, -30, 0)


def physio():
    """Lying on the table while the therapist treats the back."""
    box((3.1, .24, 1.05), mat('#2b9bd9', rough=.45), (0, -.1, .1), r=.1)
    for x in (-1.15, 1.15):
        for z in (-.25, .5):
            rod((x, -.2, z), (x * 1.08, -1.15, z), .08, metal())
    box((.6, .16, .7), mat('#ffffff', rough=.6), (1.15, .08, .1), r=.07)
    person((1.18, .42, .12), (.72, .3, .12), (-.25, .24, .12), (.45, -.1, 1),
           [((.95, .18, .62), (1.35, .12, .62)), ((.95, .12, -.3), (1.3, .12, -.3))][::-1],
           [((-.85, .2, .24), (-1.4, .2, .24)), ((-.85, .2, -.02), (-1.4, .2, -.02))],
           top='#ffc62e', bottom='#28463d', skin=0, hair='#a8622a', shoes=None, feet=(-1, .1, 0), smile=True)
    person((-.28, 1.98, -.55), (-.22, 1.58, -.5), (-.35, .62, -.8), (.1, -.35, 1),
           [((.3, 1.1, -.2), (.25, .62, .1)), ((-.62, 1.05, -.2), (-.12, .62, .15))],
           [((-.2, .0, -.8), (-.2, -1.0, -.8)), ((-.5, 0, -.8), (-.5, -1.0, -.8))],
           top='#ffffff', bottom='#2b5fd9', skin=1, hair='#221510', long=True, style='short', feet=(0, 0, 1))
    plate(rounded([(-.07, -.2), (.07, -.2), (.07, -.07), (.2, -.07), (.2, .07), (.07, .07), (.07, .2), (-.07, .2), (-.07, .07), (-.2, .07), (-.2, -.07), (-.07, -.07)], .02, 3), .1, mat('#f2283f'), r=.03, loc=(1.2, 1.75, 0), rot=(0, 20, 0)).scale = (1.9,) * 3
    return (12, -18, 0)


def hyrox():
    """Pushing the sled."""
    K, Y = mat('#33485a'), mat('#ffc62e')
    for z in (-.42, .42):
        tube([(.5, -.78, z), (.62, -.95, z), (2.1, -.95, z), (2.28, -.75, z)], .09, K)
        rod((.72, -.9, z), (.72, .55, z), .08, Y)
    box((1.5, .14, .95), Y, (1.38, -.78, 0), r=.05)
    for i, (c, r) in enumerate((('#f2283f', .58), ('#2b7cf0', .58), ('#19b886', .5))):
        cyl(r, .26, c, (1.5, -.56 + i * .275, 0), (90, 0, 0), r=.08)
    cyl(.09, .9, metal(), (1.5, -.1, 0), (90, 0, 0))
    person((-.2, .98, 0), (-.36, .58, 0), (-1.18, .02, 0), (1, -.1, 0),
           [((.2, .15, -.5), (.68, .35, -.42)), ((.2, .15, .5), (.68, .35, .42))],
           [((-.72, -.42, -.15), (-1.15, -.92, -.15)), ((-1.62, -.45, .15), (-2.15, -.85, .15))],
           top='#28463d', bottom='#f2283f', skin=1, hair='#1f140f', style='band', gear='#ffc62e', shoes='#ffffff', sleeves=False, feet=[(1, 0, 0), (.8, -.5, 0)])
    return (14, -30, 0)


def bootcamp():
    """Push-ups on the grass."""
    grass(2.0, .85, -.98)
    person((1.12, .55, 0), (.82, .2, 0), (-.22, -.28, 0), (.85, .2, .25),
           [((1.0, -.38, -.5), (.85, -.8, -.4)), ((1.0, -.38, .5), (.85, -.8, .4))],
           [((-.85, -.52, -.14), (-1.48, -.68, -.14)), ((-.85, -.52, .14), (-1.48, -.68, .14))],
           top='#7c8f3a', bottom='#3a3f2a', skin=2, hair='#3a2116', style='band', gear='#f2283f', shoes='#ff5a2e', feet=(-.15, -1, 0))
    for x, z, c in ((-1.3, -.55, '#ff8a1f'), (.2, -.62, '#ff8a1f')):
        lathe([(0, 0), (.26, 0), (.26, .06), (.17, .08), (.05, .55), (0, .56)], mat(c, rough=.4), loc=(x, -.88, z))
        lathe([(.128, .2), (.145, .22), (.1, .36), (.085, .37)], mat('#ffffff'), loc=(x, -.88, z))
    return (16, -28, 0)


def swimming():
    """Front crawl, coming towards you, along the lane rope."""
    water(0, 2.0, 1.15)
    person((.35, .72, .3), (.12, .42, .18), (-.75, -.12, -.1), (.8, .12, .75),
           [((.3, 1.12, -.5), (.98, 1.25, -.42)), ((.35, .12, .75), (.9, -.02, .85))],
           [((-1.0, -.2, -.25), (-1.3, -.1, -.25)), ((-1.0, -.2, .05), (-1.3, -.15, .05))],
           top='#1f3f9e', bottom='#1f3f9e', skin=0, style='swim', gear='#f2283f', shoes=None, sleeves=False, feet=(-1, .1, 0))
    for p, r in (((.95, .2, .75), .17), ((1.18, .16, .55), .12), ((.7, .17, .95), .12), ((.1, .16, .8), .13), ((-.1, .15, .62), .1), ((-1.45, .2, -.1), .2), ((-1.62, .34, .0), .14), ((-1.3, .36, -.2), .13), ((-1.5, .18, .18), .13)):
        ball(r, mat('#f0fbff', rough=.3, coat=1), p)
    for i in range(9):
        cyl(.1, .3, '#ffffff' if i % 2 else '#f2283f', (-1.3 + i * .33, .2, -.92 + .0 * i), (0, 90, 0), r=.04)
    return (26, -22, 0)


def climbing():
    """On a rope against the rock."""
    rock = [(.1, -2.0), (1.5, -2.0), (1.6, 1.9), (.35, 1.9), (.55, 1.2), (.22, .5), (.5, -.2), (.15, -.9), (.4, -1.5)]
    plate(rounded(rock, .1, 4), 1.3, mat('#8791a3', rough=.8, coat=0), r=.1, loc=(0, 0, -.1))
    for x, y, z, r in ((.42, 1.0, .55, .2), (.4, .1, .56, .16), (.35, -.75, .56, .2)):
        ball(r, mat('#a7b1c2', rough=.8, coat=0), (x + .25, y, z), scale=(1.3, .8, .6))
    rod((-.35, 1.9, 0), (-.42, -.05, .1), .05, rubber('#ffc62e'))
    rod((-.35, 1.9, 0), (.5, 1.86, 0), .05, rubber('#ffc62e'))
    ring(.16, .05, metal(), (.0, 1.86, 0))
    tube([(-.42, -.05, .1), (-.6, -.9, .2), (-.45, -1.6, .25), (-.7, -2.0, .2)], .05, rubber('#ffc62e'))
    person((-.55, 1.0, .05), (-.62, .58, .05), (-.55, -.3, .05), (.92, .3, .3),
           [((-.28, .95, -.3), (.18, 1.15, -.2)), ((-.15, .35, .55), (.25, .62, .5))],
           [((.0, -.2, -.15), (.1, -.82, -.1)), ((-.35, -.95, .25), (.1, -1.5, .28))],
           top='#ff5a2e', bottom='#2b5fd9', skin=0, style='helmet', gear='#ffc62e', shoes='#28463d', feet=(1, 0, 0))
    for s in (1,):
        ring(.33, .05, '#f2283f', (-.56, -.2, .05), (90, 0, 0), (1, .85, 1))
    return (8, -14, 0)


def bouldering():
    """Hanging from the coloured holds."""
    wall = [(-1.5, -1.9), (1.5, -1.9), (1.5, 1.9), (-1.5, 1.9)]
    plate(rounded(wall, .3, 6), .45, mat('#f4d6a8', rough=.7, coat=.1), r=.12, loc=(0, 0, -.75))
    def hold(x, y, c, r=.3):
        blob([((-.4, 0, 0), .8), ((.35, .12, 0), .9), ((0, -.3, 0), .7)], mat(c, rough=.45), loc=(x, y, -.48), scale=(r, r, r * .9))
    for x, y, c, r in ((-.9, .8, '#f2283f', .36), (.85, 1.1, '#19b886', .36), (-1.0, -.75, '#2b7cf0', .34), (.75, -1.2, '#ffb300', .36), (1.05, .05, '#ff6fb0', .3), (-.75, 1.5, '#8f5cf0', .28), (.35, 1.6, '#ffb300', .24), (-.25, -1.5, '#ff6fb0', .26)):
        hold(x, y, c, r)
    # Looks up at the next hold, so we see the back and one cheek
    person((.06, .86, .12), (0, .48, .06), (-.05, -.38, .08), (.72, .42, -.55),
           [((-.62, .3, .0), (-.84, .78, -.2)), ((.62, .62, .02), (.84, 1.06, -.2))],
           [((-.66, -.3, .12), (-.86, -.74, -.12)), ((.58, -.62, .14), (.7, -1.12, -.12))],
           top='#14b8a6', bottom='#28463d', skin=1, hair='#1f140f', style='curly', shoes='#ffc62e', sleeves=False, feet=[(-.35, .15, -1), (.35, .1, -1)])
    return (6, -20, 0)


def canyoning():
    """Abseiling through a waterfall."""
    def rock(pts, d, c, loc):
        plate(rounded(pts, .1, 4), d, mat(c, rough=.8, coat=0), r=.1, loc=loc)
    rock([(-1.75, -1.7), (-.7, -1.7), (-.85, -.4), (-.7, .6), (-.8, 1.7), (-1.75, 1.7)], .9, '#8a6a58', (0, 0, -.5))
    rock([(.75, -1.7), (1.75, -1.7), (1.75, 1.5), (.8, 1.5), (.95, .4), (.75, -.6)], .9, '#8a6a58', (0, 0, -.5))
    for i in range(8):
        x = -.8 + i * .23
        tube([(x, 1.55, -.9), (x, 1.62, -.6), (x, 1.4, -.35), (x, 0, -.3), (x, -1.6, -.25)], .14, mat(('#3aa9ff', '#9fe2ff', '#2b8cf0')[i % 3], rough=.12, coat=1))
    for x, y in ((-1.3, 1.72), (-1.62, 1.6), (1.25, 1.52), (1.6, 1.45)):
        ball(.28, mat('#35b85a', rough=.6, coat=.2), (x, y, -.4), scale=(1.1, .7, 1.1))
    for i in range(9):
        ball(.2 + .05 * (i % 3), mat('#f2fbff', rough=.4), (-1.1 + i * .28, -1.6, .0 + .12 * (i % 2)))
    # Leans back in the rope with both feet against the rock
    rod((.15, 1.62, -.35), (.12, .0, .5), .05, rubber('#ffc62e'))
    tube([(.12, .0, .5), (.4, -.45, .75), (.3, -1.5, .55)], .05, rubber('#ffc62e'))
    person((-.14, .84, .78), (-.1, .44, .68), (.02, -.35, .5), (.8, -.05, -.5),
           [((-.5, .25, .5), (.06, .5, .28)), ((.42, .1, .72), (.36, -.38, .72))],
           [((-.42, -.42, .25), (-.5, -.9, -.05)), ((.5, -.42, .25), (.56, -.9, -.05))],
           top='#22323f', bottom='#22323f', skin=0, style='helmet', gear='#ff5a2e', shoes='#ffc62e', long=True, feet=[(-.1, .55, -.8), (.1, .55, -.8)])
    ring(.32, .055, '#f2283f', (.01, -.28, .52), (74, 0, 0), (1, .85, 1))
    return (8, -14, 0)


def hull(color, length=1.5, w=.38, h=.32, rise=.3, power=2, parent=None, **k):
    sec = []
    for i in range(13):
        t = -1 + i / 6
        f = max(1 - abs(t) ** 2.4, .012)
        sec.append(((t * length, abs(t) ** 3 * rise, 0), (0, h * f ** .8, 0), (0, 0, w * f)))
    return loft(sec, color, power=power, parent=parent, **k)


def blade(c, loc, rot, s=1, parent=None):
    return plate([(-.07, .1), (-.2, -.1), (-.25, -.45), (-.13, -.66), (.13, -.66), (.25, -.45), (.2, -.1), (.07, .1)], .11, c, r=.05, smooth=True, loc=loc, rot=rot, scale=s, parent=parent)


def stick(a, b, c, tip, ends=(1,), r=.06, s=1.15):
    """A shaft from a to b with a blade at b, and at a too with ends=(0, 1)."""
    a, b = V(a), V(b)
    rod(a, b, r, c)
    for e in ends:
        p, d = (b, b - a) if e else (a, a - b)
        q = d.normalized()
        # The blade hangs along the shaft with its flat side to the viewer
        y = -q
        z = (V((0, 0, 1)) - y * y.z).normalized()
        o = blade(tip, (0, 0, 0), (0, 0, 0))
        o.matrix_local = Matrix.Translation(p) @ Matrix((y.cross(z), y, z)).transposed().to_4x4() @ Matrix.Scale(s, 4)


def rowing():
    """In a rowing boat, oar in hand."""
    water(-.62, 2.1, .9)
    hull(mat('#f2283f'), 2.0, .5, .42, .42, loc=(0, -.3, 0))
    loft([((0, .02, 0), (1.15, 0, 0), (0, 0, .36)), ((0, .07, 0), (1.12, 0, 0), (0, 0, .34))], mat('#8a4a22', rough=.6), loc=(0, -.02, 0))
    person((-.55, 1.35, 0), (-.5, .95, 0), (-.2, .15, 0), (1, 0, .25),
           [((-.05, .62, -.5), (.42, .68, -.42)), ((-.05, .62, .5), (.42, .68, .42))],
           [((.45, .42, -.14), (.95, .12, -.14)), ((.45, .42, .14), (.95, .12, .14))],
           top='#ffffff', bottom='#2b5fd9', skin=2, hair='#5a3219', style='short', shoes='#28463d', feet=(.6, .8, 0))
    stick((.55, .78, .2), (-.35, -.42, 1.75), mat('#fff0d0'), '#ffc62e', r=.07, s=1.3)
    stick((.55, .78, -.2), (-.1, .2, -1.7), mat('#fff0d0'), '#ffc62e', r=.07, s=1.3)
    return (22, -24, 0)


def kayaking():
    water(-.5, 2.1, .85)
    hull(mat('#ff5a2e'), 2.05, .45, .36, .4, loc=(0, -.22, 0))
    hull(mat('#ffc62e'), 1.9, .43, .17, .36, loc=(0, -.02, 0))
    tube([(.5 * cos(t) - .1, .17, .31 * sin(t)) for t in [i * tau / 16 for i in range(16)]], .07, '#28463d', closed=True)
    person((-.12, 1.32, 0), (-.12, .92, 0), (-.12, .1, 0), (.75, 0, .65),
           [((.45, .55, -.4), (.55, .98, -.1)), ((-.4, .45, .55), (.02, .5, .72))],
           [((.4, .05, -.1), (.8, .0, -.1)), ((.4, .05, .1), (.8, .0, .1))],
           top='#2b7cf0', bottom='#28463d', skin=0, style='helmet', gear='#f2283f', long=True)
    stick((1.25, 1.55, -.55), (-.75, -.08, 1.25), mat('#ffffff'), '#19b886', (0, 1), s=1.25)
    return (18, -22, 0)


def rafting():
    """Three in a raft on white water."""
    water(-.62, 2.1, 1.0)
    out = rounded([(-1.6, -.78), (1.6, -.78), (1.6, .78), (-1.6, .78)], .6, 6)
    tube([(x, -.25 + .3 * max(0, (abs(x) - .8) / .8) ** 2, z) for x, z in out], .34, mat('#f2283f'), closed=True)
    box((2.7, .12, 1.3), rubber('#2f4f8f'), (0, -.42, 0), r=.05)
    for i, (x, z, c, hc, sk) in enumerate(((-.95, -.15, '#ffc62e', '#2b7cf0', 1), (0, .1, '#ff8a1f', '#ffffff', 0), (.95, -.15, '#ffc62e', '#19b886', 2))):
        person((x, 1.05, z), (x, .68, z), (x, .0, z), (.6, 0, .8),
               [((x + .42, .35, z - .25), (x + .5, .62, z + .2)), ((x - .4, .3, z + .4), (x + .05, .3, z + .62))],
               [((x + .3, -.1, z + .3), (x + .3, -.35, z + .2)), ((x - .2, -.1, z + .4), (x - .2, -.35, z + .3))],
               top=c, bottom='#28463d', skin=sk, style='helmet', gear=hc, shoes='#28463d', size=.9)
    for x in (-.5, .55):
        stick((x + .35, .95, .55), (x - .3, -.4, 1.25), mat('#ffffff'), '#2b7cf0', s=1.0)
    for x, y, z, r in ((-1.9, -.4, .35, .2), (-1.75, -.3, .6, .14), (1.95, -.35, .3, .22), (1.8, -.38, .6, .15), (.4, -.45, 1.05, .12), (-.9, -.45, 1.05, .14), (1.2, -.45, .95, .12)):
        ball(r, mat('#f2fbff', rough=.4), (x, y, z))
    return (20, -16, 0)


def paddleboarding():
    water(-1.8, 2.0, .9)
    hull(mat('#ffc62e'), 1.9, .5, .15, .3, power=3, loc=(0, -1.58, 0))
    hull(mat('#ffffff'), 1.75, .43, .09, .26, power=3, loc=(0, -1.5, 0))
    person((-.05, 1.15, 0), (-.1, .74, 0), (-.25, -.15, 0), (.8, 0, .6),
           [((.35, .55, -.35), (.55, 1.0, .1)), ((.1, .2, .55), (.5, .2, .55))],
           [((-.02, -.72, -.2), (-.16, -1.26, -.24)), ((-.12, -.72, .22), (-.3, -1.26, .26))],
           top='#ff6fb0', bottom='#2b5fd9', skin=2, hair='#3a2116', style='tail', gear='#ffc62e', shoes=None, sleeves=False, feet=(1, 0, .2))
    stick((.55, 1.12, .05), (.42, -1.4, 1.0), mat('#28463d'), '#19b886', r=.065, s=1.35)
    return (14, -24, 0)


def hiking():
    """With a rucksack and poles."""
    grass(1.5, .8, -1.62)
    person((.1, 1.2, 0), (.05, .8, 0), (-.05, -.1, 0), (.9, 0, .45),
           [((.45, .35, -.5), (.9, .42, -.45)), ((-.05, .3, .55), (.4, .2, .65))],
           [((.45, -.55, -.15), (.5, -1.25, -.15)), ((-.2, -.7, .15), (-.65, -1.22, .15))],
           top='#19a86b', bottom='#a8743f', skin=0, hair='#a8622a', style='short', shoes='#7a4522', feet=[(1, 0, 0), (.9, -.4, 0)])
    R = mat('#ff5a2e', rough=.5, coat=.2)
    box((.6, 1.05, .75), R, (-.52, .48, 0), (0, 0, -3), r=.22)
    box((.3, .5, .55), mat('#d93d17', rough=.5, coat=.2), (-.86, .28, 0), r=.13)
    cyl(.2, .95, mat('#2b7cf0', rough=.6), (-.5, 1.12, 0), r=.07)
    for z in (-.25, .25):
        ring(.21, .035, '#ffc62e', (-.5, 1.12, z))
        tube([(-.35, .9, z), (0, .92, z), (.24, .6, z), (.2, .15, z * 1.1), (-.3, .05, z)], .06, '#ffc62e')
    for h, f in (((.9, .55, -.45), (1.0, -1.5, -.45)), ((.4, .35, .65), (.1, -1.5, .62))):
        rod(h, f, .045, metal())
        rod((h[0], h[1] - .2, h[2]), (h[0], h[1] + .08, h[2]), .075, rubber('#28463d'))
    return (10, -24, 0)


def walking():
    person((.1, 1.2, 0), (.05, .8, 0), (0, -.1, 0), (.85, 0, .5),
           [((-.42, .3, -.4), (-.35, -.15, -.35)), ((.4, .25, .45), (.8, .45, .4))],
           [((.38, -.65, -.14), (.62, -1.3, -.14)), ((-.15, -.72, .14), (-.68, -1.18, .14))],
           top='#2b9bf5', bottom='#33485a', skin=2, hair='#3a2116', style='bun', gear='#ffc62e', shoes='#ff5a2e', long=True, feet=[(1, .25, 0), (.8, -.6, 0)])
    return (8, -28, 0)


def dance():
    """Under the mirror ball."""
    person((.0, 1.1, 0), (-.05, .7, 0), (0, -.15, 0), (.25, .1, 1),
           [((.55, .95, .1), (.85, 1.5, .1)), ((-.6, .45, .2), (-.35, .0, .35))],
           [((.5, -.65, .15), (.3, -1.35, .0)), ((-.35, -.75, .1), (-.85, -1.25, .05))],
           top='#ff3f8f', bottom='#6a2fd0', skin=1, hair='#1f140f', style='curly', shoes='#ffc62e', sleeves=False, feet=[(.5, -.1, .8), (-.7, -.2, .6)])
    lathe([(.33, .32), (.45, .0), (.78, -.42), (.72, -.5), (.3, -.35)], mat('#ff3f8f'), loc=(0, -.2, 0))
    g = group((-.95, 1.55, -.2), scale=.5)
    ball(.94, mat('#5a3fa8', rough=.5), parent=g)
    N = 9
    cols = ['#ff8fd0', '#9fe3ff', '#ffe08a', '#c9b2ff', '#f4f7ff', '#dfe6ff']
    k = 0
    for i in range(N):
        la = -90 + 180 * (i + .5) / N
        r = cos(radians(la))
        n = max(4, round(2 * N * r))
        for j in range(n):
            k += 1
            a = 360 * j / n
            p = V((r * sin(radians(a)), sin(radians(la)), r * cos(radians(a))))
            box((tau * r / n * .88, pi / N * .88, .08), mat(cols[(k * 7 + i * 3) % 6], rough=.15, metal=.6, coat=1), tuple(p * .96), (-la, a, 0), r=.02, parent=g)
    rod((0, .95, 0), (0, 1.5, 0), .07, metal(), parent=g)
    for x, y, s in ((1.05, .3, .24), (-1.05, .45, .2), (1.0, -.7, .18)):
        plate(rounded([((s if i % 2 == 0 else s * .28) * cos(i * tau / 8 + pi / 2), (s if i % 2 == 0 else s * .28) * sin(i * tau / 8 + pi / 2)) for i in range(8)], .03), .1, mat('#ffcc2e', glow=.2), r=.03, loc=(x, y, .3))
    return (8, -12, 0)


def martial_arts():
    """A high kick in a white suit."""
    person((-.55, 1.05, 0), (-.42, .66, 0), (0, -.1, 0), (.85, .1, .5),
           [((-.2, .3, -.5), (.12, .68, -.45)), ((-.6, .15, .48), (-.15, .3, .7))],
           [((.62, .32, -.1), (1.35, .85, -.1)), ((-.05, -.8, .1), (-.05, -1.5, .1))],
           top='#f2f6fb', bottom='#e6edf5', skin=2, hair='#1f140f', style='short', shoes=None, long=True, feet=[(-.45, .85, 0), (.9, 0, .4)])
    n = V((-.42, .76, 0)).normalized()
    b = group((-.06, .0, 0), (0, 0, 28))
    ring(.3, .075, mat('#22262e', rough=.4), rot=(90, 0, 0), scale=(1, .9, 1), parent=b)
    for a in (-20, 14):
        h = group((.28, 0, .12), (0, 50, a), parent=b)
        box((.14, .5, .06), mat('#22262e', rough=.4), (0, -.26, 0), r=.025, parent=h)
    plate(rounded([(-.42, -.2), (.42, -.2), (.42, .2), (-.42, .2)], .05), .1, mat('#e0a05a', rough=.5), r=.03, loc=(1.66, 1.12, -.1), rot=(0, 30, -52))
    return (8, -22, 0)


def indoor_skiing():
    """Skiing on the rolling carpet, with a bar to hold."""
    g = group(rot=(0, 0, -12))
    plate(rounded([(-1.7, -.2), (1.7, -.2), (1.7, .2), (-1.7, .2)], .195, 10), 1.5, rubber('#8da3b3'), r=.05, loc=(0, -1.5, 0), parent=g)
    for i in range(9):
        box((.08, .04, 1.4), '#ffffff', (-1.3 + i * .32, -1.3, 0), r=.015, parent=g)
    for z in (-.8, .8):
        box((2.9, .24, .12), '#2b7cf0', (0, -1.5, z), r=.05, parent=g)
        for x in (-1.5, 1.5):
            cyl(.19, .16, metal(), (x, -1.5, z), r=.05, parent=g)
        rod((1.5, -1.45, z), (1.5, -.15, z), .07, metal(), parent=g)
    rod((1.5, -.15, -.8), (1.5, -.15, .8), .1, '#ffc62e', parent=g)
    for z in (-.25, .25):
        loft([((-1.15 + 2.1 * t, -1.2 + 1.1 * max(0, t - .84) ** 1.1, z), (0, .045, 0), (0, 0, .14 if t < .95 else .08)) for t in [i / 14 for i in range(15)]], '#f2283f', power=4, parent=g)
    person((.25, .82, 0), (.12, .45, 0), (-.5, -.2, 0), (.85, 0, .5),
           [((.5, .0, -.5), (.95, .12, -.5)), ((.4, -.08, .55), (.9, .02, .6))],
           [((.12, -.55, -.24), (-.2, -1.0, -.25)), ((.12, -.55, .24), (-.2, -1.0, .25))],
           top='#ffc62e', bottom='#2b5fd9', skin=0, style='helmet', gear='#2b7cf0', shoes='#28463d', long=True, feet=(1, 0, 0), parent=g)
    for z in (-.5, .6):
        rod((.95, .15, z), (.25, -1.1, z * 1.35), .04, metal(), parent=g)
    return (16, -30, 0)


def snow_slope(y=-1.7, tilt=-14):
    """Snow to slide down on, to the right."""
    plate(ellipse(1.95, .8), .3, mat('#dcefff', rough=.7, coat=.1, soft=.3), r=.14, loc=(0, y, 0), rot=(90, 0, 0)).parent = (g := group(rot=(0, 0, tilt)))
    return g


def spray(points):
    for x, y, z, r in points:
        ball(r, mat('#dcefff', rough=.6, soft=.3), (x, y, z))


def skiing():
    """Downhill, in a tuck."""
    g = snow_slope(-1.55)
    for z in (-.25, .25):
        loft([((-1.55 + 3.0 * t, -1.34 + 1.3 * max(0, t - .84) ** 1.1, z), (0, .05, 0), (0, 0, .15 if t < .95 else .09)) for t in [i / 14 for i in range(15)]], mat('#f2283f'), power=4, parent=g)
    person((.42, .62, 0), (.25, .24, 0), (-.5, -.3, 0), (.85, 0, .5),
           [((.55, -.25, -.55), (1.0, .0, -.5)), ((.45, -.3, .6), (.95, -.08, .62))],
           [((.22, -.62, -.24), (-.1, -1.14, -.25)), ((.22, -.62, .24), (-.1, -1.14, .25))],
           top='#2b7cf0', bottom='#24375f', skin=0, style='helmet', gear='#ffc62e', shoes='#28463d', long=True, feet=(1, 0, 0), parent=g)
    for z in (-.5, .62):
        rod((1.08, .03, z), (-.95, -.62, z * 1.55), .05, '#ffc62e', parent=g)
        ring(.14, .03, '#28463d', (-.78, -.57, z * 1.52), (0, 90, 18), parent=g)
    spray(((-1.7, -.85, .2, .2), (-1.9, -.65, 0, .13), (-1.5, -.9, .5, .15), (-1.95, -.9, .3, .1)))
    return (10, -30, 0)


def snowboarding():
    """Arms wide, carving."""
    g = snow_slope(-1.75)
    b = group((0, -1.48, 0), (-10, 0, 0), parent=g)
    loft([((1.5 * t, .9 * max(0, abs(t) - .74) ** 1.25, 0), (0, .06, 0), (0, 0, .36 * (1 if abs(t) < .8 else max(1 - ((abs(t) - .8) / .203) ** 2, .02) ** .5))) for t in [-1 + i / 10 for i in range(21)]], mat('#8f4df5'), power=5, parent=b)
    person((.1, .82, .1), (.05, .42, .06), (-.02, -.38, -.1), (.7, .05, .7),
           [((.6, .42, -.35), (1.08, .62, -.3)), ((-.55, .3, .2), (-1.05, .5, .3))],
           [((.52, -.72, .12), (.5, -1.28, .0)), ((-.5, -.72, .12), (-.52, -1.28, .0))],
           top='#ff6a2e', bottom='#24375f', skin=1, style='helmet', gear='#19b886', shoes='#28463d', long=True, feet=(.15, 0, 1), parent=g)
    spray(((-1.6, -1.3, .2, .24), (-1.85, -1.05, .1, .16), (-1.4, -1.35, .5, .18), (-1.95, -1.35, .3, .13), (-1.7, -.8, .1, .09)))
    return (10, -14, 0)


def sledding():
    """Down the hill on a wooden sled."""
    g = snow_slope(-1.35, -16)
    W, R = mat('#d98b45', rough=.5, coat=.3), mat('#f2283f')
    for s in (-1, 1):
        tube([(-1.3, -1.1, s * .42), (.9, -1.1, s * .42), (1.35, -.95, s * .42), (1.5, -.62, s * .42), (1.32, -.4, s * .42)], .085, R, parent=g)
        for x in (-.95, 0, .85):
            rod((x, -1.05, s * .42), (x, -.7, s * .4), .065, R, parent=g)
    for i in range(4):
        box((2.3, .1, .2), W, (-.1, -.64, -.36 + i * .24), r=.04, parent=g)
    rod((1.32, -.4, -.42), (1.32, -.4, .42), .07, R, parent=g)
    person((-.62, 1.0, 0), (-.55, .6, 0), (-.4, -.3, 0), (.85, .05, .55),
           [((-.05, .3, -.5), (.4, .2, -.35)), ((-.05, .22, .52), (.42, .2, .4))],
           [((.35, -.12, -.2), (.95, -.42, -.2)), ((.35, -.12, .22), (.95, -.42, .22))],
           top='#19a8d8', bottom='#24375f', skin=0, hair='#f2283f', style='bun', gear='#ffffff', shoes='#28463d', long=True, feet=(.5, .85, 0), parent=g)
    tube([(.42, .2, -.35), (.9, .0, -.38), (1.32, -.38, -.38)], .04, '#ffc62e', parent=g)
    tube([(.42, .2, .4), (.9, .0, .4), (1.32, -.38, .38)], .04, '#ffc62e', parent=g)
    tube([(-.85, .62, .2), (-1.15, .7, .1), (-1.45, .55, .15), (-1.7, .68, .1)], .1, '#ffc62e', radii=[1, 1, 1.1, .9], parent=g)
    spray(((-1.75, -.95, .3, .22), (-1.95, -.7, .1, .14), (-1.55, -1.0, .6, .16)))
    return (12, -28, 0)


def mountain_biking():
    """Off a hill."""
    g = group((0, .1, 0), (0, 0, 16))
    bike('#19b886', mat('#ffc62e'), tyre=.14, bars='flat', parent=g)
    for p in (-.95, .95):
        for i in range(20):
            a = i * tau / 20
            box((.1, .08, .26), rubber(INK), (p + .755 * cos(a), .755 * sin(a), 0), (0, 0, math.degrees(a)), r=.02, parent=g)
    person((.28, 2.28, 0), (.1, 1.9, 0), (-.55, 1.32, 0), (.9, -.05, .4),
           [((.5, 1.55, -.52), (.5, 1.24, -.48)), ((.45, 1.5, .55), (.5, 1.24, .48))],
           [((.12, .82, -.24), (-.3, .22, -.22)), ((.2, .62, .24), (.08, -.1, .24))],
           top='#ff5a2e', bottom='#24375f', skin=2, style='helmet', gear='#2b7cf0', shoes='#ffc62e', feet=(1, .0, 0), parent=g)
    hill = [(-1.95, -1.9), (1.75, -1.9), (1.75, -.75), (1.5, -.42), (.9, -.52), (-.4, -.92), (-1.95, -1.3)]
    plate(rounded(hill, .12), 1.1, mat('#9a6238', rough=.8, coat=0), r=.08)
    plate(rounded([(-2.0, -1.33), (-.4, -.95), (.9, -.55), (1.5, -.45), (1.82, -.74), (1.78, -.48), (1.55, -.24), (.9, -.33), (-.4, -.74), (-2.0, -1.12)], .06), 1.2, mat('#45bd4b', rough=.7, coat=.1), r=.06)
    for x, y, r in ((-.9, -1.55, .13), (.3, -1.3, .16), (1.1, -1.1, .12), (1.0, -1.6, .1)):
        ball(r, mat('#c49a72', rough=.7), (x, y, .54), scale=(1.3, .9, .4))
    return (10, -24, 0)


def kick_scooter():
    g = group()
    C, K = mat('#19b886'), rubber(INK)
    for x in (-1.0, 1.0):
        ring(.27, .115, K, (x, -1.35, 0), parent=g)
        cyl(.21, .16, '#ffc62e', (x, -1.35, 0), r=.03, parent=g)
        cyl(.07, .32, metal(), (x, -1.35, 0), r=.02, parent=g)
    box((1.45, .13, .46), C, (-.12, -1.26, 0), r=.055, parent=g)
    tube([(.5, -1.26, 0), (.72, -1.14, 0), (.82, -.85, 0)], .095, C, parent=g)
    rod((.96, -1.3, 0), (.62, .4, 0), .1, C, parent=g)
    rod((.62, .42, -.52), (.62, .42, .52), .06, metal(), parent=g)
    for s in (-1, 1):
        rod((.62, .42, s * .34), (.62, .42, s * .62), .095, '#ff5a2e', parent=g)
    person((-.12, 1.3, 0), (-.16, .92, 0), (-.3, .0, 0), (.9, 0, .45),
           [((.2, .42, -.52), (.56, .5, -.48)), ((.15, .36, .58), (.56, .5, .5))],
           [((.1, -.55, -.12), (-.05, -1.08, -.08)), ((-.5, -.62, .16), (-1.15, -.82, .2))],
           top='#ffc62e', bottom='#2b5fd9', skin=3, hair='#1f140f', style='curly', shoes='#f2283f', feet=[(1, 0, 0), (-.1, -1, 0)], parent=g)
    return (10, -32, 0)


def korfball():
    """A shot at the yellow basket on its pole."""
    Y = mat('#ffc21f', rough=.45)
    lathe([(0, 0), (.5, 0), (.5, .07), (.15, .14), (0, .14)], '#28463d', loc=(1.1, -2.0, -.2))
    rod((1.1, -1.95, -.2), (1.1, 1.3, -.2), .075, '#eef3f0')
    b = group((.62, 1.0, 0))
    lathe([(.36, 0), (.44, .7), (.4, .7), (.32, 0)], mat('#e8a30c', rough=.6), parent=b)
    for i in range(4):
        ring(.375 + i * .025, .05, Y, (0, .06 + i * .2, 0), (90, 0, 0), parent=b)
    ring(.46, .075, Y, (0, .72, 0), (90, 0, 0), parent=b)
    for i in range(14):
        a = i * tau / 14
        rod((.38 * cos(a), .04, .38 * sin(a)), (.455 * cos(a), .7, .455 * sin(a)), .035, Y, parent=b)
    s = group((-.28, 2.12, .2))
    ball(.36, mat('#f2283f', rough=.4), parent=s)
    for r in ((0, 0, 0), (90, 0, 0), (0, 90, 0)):
        ring(.352, .022, '#ffffff', rot=(r[0] + 20, r[1] + 25, r[2]), parent=s)
    person((-.72, .78, .1), (-.72, .38, .1), (-.78, -.5, .1), (.9, .42, .32),
           [((-.28, .78, -.15), (-.34, 1.4, .0)), ((-1.05, .8, .5), (-.72, 1.45, .45))],
           [((-.42, -1.0, .0), (-.72, -1.52, -.05)), ((-.95, -1.1, .3), (-1.1, -1.72, .2))],
           top='#ff7a1a', bottom='#ffffff', skin=0, hair='#c9722e', style='tail', gear='#ffffff', shoes='#2b5fd9', feet=(.85, -.5, .15))
    return (8, -16, 0)


def strength():
    """A barbell overhead."""
    rod((-1.5, 1.35, 0), (1.5, 1.35, 0), .06, metal())
    for s in (-1, 1):
        cyl(.58, .2, '#f2283f', (s * 1.12, 1.35, 0), (0, 90, 0), r=.07)
        cyl(.44, .18, '#2b7cf0', (s * 1.32, 1.35, 0), (0, 90, 0), r=.06)
        cyl(.12, .2, '#ffc62e', (s * 1.5, 1.35, 0), (0, 90, 0), r=.04)
    person((0, .72, .08), (0, .32, 0), (0, -.5, 0), (0, .05, 1),
           [((.72, .6, .02), (.62, 1.32, .05)), ((-.72, .6, .02), (-.62, 1.32, .05))],
           [((.5, -.95, .2), (.5, -1.62, 0)), ((-.5, -.95, .2), (-.5, -1.62, 0))],
           top='#7a4df0', bottom='#28463d', skin=1, hair='#1f140f', style='band', gear='#ffc62e', shoes='#ffc62e', sleeves=False, feet=[(.35, 0, 1), (-.35, 0, 1)])
    return (6, -18, 0)
