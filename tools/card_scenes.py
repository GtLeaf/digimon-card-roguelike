"""普通牌满幅的画：五张近景，和画好的图案背后的底景。

近景（FULL 里的牌）照炉石的画法：贴近一个瞬间，铺满画框，只有一种主光。别的牌还是一个静态主体，后面垫一张
单色的底景。按高度算明暗，再压成几级颜色：画布 72×72，每格细分 5×5，左右各裁掉 8 格，成图 56×72。
要紧的东西放在正中偏上，牌矮的时候上下会裁掉。由 build_card_art.py 调用。
"""

import numpy as np
from PIL import Image

N = 72
K = 5
S = N * K
Y, X = np.mgrid[0:S, 0:S]
X = (X + 0.5) / K
Y = (Y + 0.5) / K
L = np.array([-0.52, -0.62, 0.59])
L /= np.linalg.norm(L)
H = L + np.array([0, 0, 1])
H /= np.linalg.norm(H)


def hx(s):
    return [tuple(int(c[i : i + 2], 16) for i in (0, 2, 4)) for c in s.split()]


STEEL = hx('232c40 3c4a66 5f7291 8b9fba bccadb f4f9ff')
BRASS = hx('3a2110 6b3f17 9c6420 cf9233 f0c55a fff0b0')
CLOTH = hx('6d5c5c 9a8880 c9b9a8 e8ddca fffaf0')
SILVER = hx('2b2b3d 4c4e66 777c96 a7aec4 d3d9e6 ffffff')
INK = (37, 24, 38)


def rot(cx, cy, deg, sc=1.0):
    a = np.radians(deg)
    x = (X - cx) / sc
    y = (Y - cy) / sc
    return x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)


def capsule(x, y, p, q, r0, r1=None):
    r1 = r0 if r1 is None else r1
    px, py = p
    qx, qy = q
    dx, dy = qx - px, qy - py
    t = np.clip(((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
    r = r0 + (r1 - r0) * t
    d = np.hypot(x - px - dx * t, y - py - dy * t)
    return d < r, np.sqrt(np.clip(r * r - d * d, 0, None))


def ball(x, y, cx, cy, rx, ry=None):
    ry = ry or rx
    d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
    return d < 1, np.sqrt(np.clip(1 - d, 0, None)) * min(rx, ry)


def ring(x, y, cx, cy, rx, ry, w):
    """椭圆环：离中线多远。"""
    a = np.hypot((x - cx) / rx, (y - cy) / ry)
    d = np.abs(a - 1) * (rx + ry) / 2
    return d < w, np.sqrt(np.clip(w * w - d * d, 0, None))


def poly(x, y, pts, bevel=2.0, flat=1.0):
    d = np.full_like(x, 1e9)
    inside = np.ones_like(x, bool)
    pts = np.array(pts, float)
    n = len(pts)
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    s = 1 if area > 0 else -1
    for i in range(n):
        a = pts[i]
        b = pts[(i + 1) % n]
        e = b - a
        l = np.hypot(*e)
        k = s * ((x - a[0]) * -e[1] + (y - a[1]) * e[0]) / l
        inside &= k > 0
        d = np.minimum(d, k)
    return inside, np.clip(d, 0, bevel) * flat


class Art:
    def __init__(s):
        s.rgb = np.zeros((N, N, 3), int)
        s.a = np.zeros((N, N), bool)

    def part(s, shape, ramp, gain=1.0, bias=0.0, shine=0.0, tex=None, line=INK, edge=True, clip=None):
        mask, h = shape
        if clip is not None:
            mask = mask & clip
        gy, gx = np.gradient(h * 1.0, 1 / K)
        n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        lum = (n @ L) * gain + bias + shine * np.clip(n @ H, 0, 1) ** 24
        if tex is not None:
            lum = lum + tex
        m = mask.reshape(N, K, N, K).mean((1, 3))
        on = m > 0.5
        w = mask.reshape(N, K, N, K).sum((1, 3))
        v = (np.where(mask, lum, 0)).reshape(N, K, N, K).sum((1, 3)) / np.maximum(w, 1)
        if edge:
            p = np.pad(on, 1)
            out = (p[2:, 1:-1] | p[:-2, 1:-1] | p[1:-1, 2:] | p[1:-1, :-2]) & ~on
            s.rgb[out] = line
            s.a |= out
        i = np.clip((v * len(ramp)).astype(int), 0, len(ramp) - 1)
        s.rgb[on] = np.array(ramp)[i][on]
        s.a |= on
        return on

    def image(s):
        return Image.fromarray(np.dstack([s.rgb, np.where(s.a, 255, 0)]).astype('uint8'), 'RGBA')


Z0 = np.zeros_like(X)
BONE = hx('4a3d4a 8d7f80 c9bba9 efe5cf fffdf0')


def flat(m):
    return (m, Z0)


def bg(a, ramp, lum):
    a.part(flat(np.ones_like(X, bool)), hx(ramp), 0, 0, tex=lum, edge=False)


def polar(cx, cy):
    return np.hypot(X - cx, Y - cy), np.arctan2(Y - cy, X - cx)


def bez(P, width, n=260):
    best = np.full_like(X, 1e9)
    T = Z0.copy()
    side = Z0.copy()
    P = np.array(P, float)
    for t in np.linspace(0, 1, n):
        q = P.copy()
        while len(q) > 2:
            q = q[:-1] * (1 - t) + q[1:] * t
        c = q[0] * (1 - t) + q[1] * t
        d = q[1] - q[0]
        d /= np.hypot(*d)
        w = max(width(t), 0.05)
        dx, dy = X - c[0], Y - c[1]
        e = np.hypot(dx, dy) / w
        m = e < best
        best[m] = e[m]
        T[m] = t
        side[m] = ((dx * -d[1] + dy * d[0]) / w)[m]
    return best, T, side


def flames(base, amp, seed, f=0.5):
    r = np.random.default_rng(seed)
    p = r.uniform(0, 6.28, 4)
    x = X + 2.2 * np.sin(Y * 0.28 + p[0])
    return base - amp * (
        np.abs(np.sin(x * f * 0.5 + p[1])) ** 1.6 * 0.7 + np.abs(np.sin(x * f * 0.83 + p[2])) ** 2.2 * 0.45
    )


def flurry():
    a = Art()
    r, th = polar(30, 44)
    ray = np.sin(th * 17 + np.sin(th * 5) * 2)
    bg(
        a,
        '1d0b18 3a0f1e 6b1a1e a8331c e0661f ffae3c',
        0.74 - r * 0.0135 + np.where(ray > 0.45, 0.13, 0) * np.clip(r / 18, 0, 1),
    )
    G = hx('2a1420 58242c 8e3a34 c65f43 ee9a62 ffd9a0')

    def fist(cx, cy, deg, sc, dim):
        """正面的拳头：上排指节包铁，下面四指收拢，拇指横在前面。"""
        x, y = rot(cx, cy, deg, sc)
        a.part(capsule(x, y, (5, 8), (14, 26), 9.5, 9), G, 0.95, -0.16 - dim)
        a.part(capsule(x, y, (3.5, 14), (17.5, 11), 3.4, 3.4), STEEL, 1.0, -0.06 - dim, 0.3)
        a.part(capsule(x, y, (-4, 1), (4, 1), 11.5), G, 0.9, -0.14 - dim)
        for k in (10.2, 3.5, -3.4, -10.0):
            a.part(capsule(x, y, (k * 0.97, 1.5), (k * 0.93, 6.2), 3.7, 3.3), G, 1.0, 0.0 - dim, 0.2)
            a.part(capsule(x, y, (k, -7), (k, -3), 3.9, 3.6), STEEL, 1.0, 0.02 - dim, 0.5)
        a.part(capsule(x, y, (-11.6, 5.5), (-7.5, 11.6), 3.9), G, 1.0, 0.02 - dim)
        a.part(capsule(x, y, (-7.5, 11.6), (3.4, 11.2), 3.8, 3.3), G, 1.0, 0.08 - dim, 0.25)

    fist(55, 15, 16, 0.5, 0.16)
    fist(21, 20, -10, 0.66, 0.09)
    fist(38, 45, 6, 1.14, 0)
    return a


def sweep():
    a = Art()
    r, th = polar(40, 70)
    bg(
        a,
        '0d1026 161d42 21336a 2f5596 4d86c0',
        0.5 - np.abs(r - 40) * 0.013 + np.where(np.sin(r * 0.9) > 0.75, 0.07, 0),
    )
    for k, (dx, w) in enumerate(((0, 4.2), (9, 5.2), (18, 4.2))):
        b, T, s = bez(
            [
                (3 + dx * 0.3, 40 + dx * 1.15),
                (18 + dx * 0.5, 70 + dx * 0.4),
                (54 + dx * 0.25, 58 + dx * 0.6),
                (50 + dx * 0.55, 18 + dx * 0.5),
            ],
            lambda t: w * np.sin(min(t * 1.25, 1) * np.pi / 2) ** 1.2,
        )
        a.part(
            flat((b < 1) & (T < 0.93)),
            hx('2a5fb8 4aa0e6 8fdcfa dff9ff ffffff'),
            0,
            0,
            tex=0.95 - 0.75 * b**1.5 - (1 - T) * 0.45,
            edge=False,
        )
    F = hx('2a0a12 5e141c 9c2224 d63c30 f5725a')
    a.part(capsule(X, Y, (74, -4), (57, 13), 13, 12), F, 0.95, -0.05, 0.1)
    a.part(ball(X, Y, 53, 16, 12.5, 11.5), F, 1.0, 0.0, 0.1)
    for cx, cy, tx, ty in ((43.5, 16, 36, 31), (51, 23.5, 46.5, 39.5), (60, 26, 58.5, 42)):
        a.part(ball(X, Y, cx, cy, 5.6), F, 1.0, 0.07, 0.2)
        a.part(capsule(X, Y, (cx - 0.8, cy + 2.5), (tx, ty), 3.7, 0.3), BONE, 1.0, 0.1, 0.5)
    return a


def mirage():
    a = Art()
    cut = lambda x: 36 - (x - 36) * 0.62
    r, _ = polar(36, 36)
    bg(a, '0e0a26 1c1446 33217a 5536b0 8a62e0 d2b4ff', 0.72 - np.abs(Y - cut(X)) * 0.03)
    FACE = hx('5b4a72 8f7c9a cbb9b6 f0e4cc fffbe8')

    def half(ox, oy, top):
        x, y = X - 36 - ox, Y - 36 - oy
        side = (Y < cut(X) - 1.3) if top else (Y > cut(X) + 1.3)
        d = np.hypot(x, y)
        th = np.arctan2(y, x)
        a.part((ring(x, y, 0, 0, 26, 26, 4.4)), BRASS, 1.0, -0.06 if not top else 0.02, 0.35, clip=side)
        a.part(
            flat(d < 22.4),
            FACE,
            0,
            0,
            tex=(0.74 if top else 0.5) - (x + y) * 0.008 - np.where(d > 20, 0.16, 0),
            clip=side,
        )
        tick = (
            (
                np.abs(((th / (np.pi / 6)) + 0.5) % 1 - 0.5) * (np.pi / 6) * d
                < np.where(np.abs(((th / (np.pi / 2)) + 0.5) % 1 - 0.5) < 0.1, 1.5, 0.75)
            )
            & (d > 15.5)
            & (d < 20)
        )
        a.part(flat(tick), hx('3a2454'), 0, 0.5, clip=side, edge=False)
        return x, y, side

    x, y, s = half(6, 3.5, False)
    a.part(capsule(x, y, (0, 0), (3, 12.5), 1.9, 1.1), hx('6e1430 b02a44 e05a5a'), 1.0, 0, clip=s)
    x, y, s = half(-6, -3.5, True)
    a.part(capsule(x, y, (0, 0), (1.5, -15), 1.9, 0.8), hx('2a1a4a 4b3480 7a5cc0'), 1.0, 0, clip=s)
    a.part(ball(x, y, 0, 0, 3), BRASS, 1.0, 0.05, 0.4, clip=s)
    g = np.abs(Y - cut(X))
    a.part(flat(g < 1.9), hx('a77bff e2d0ff ffffff'), 0, 0, tex=1.05 - g * 0.45, edge=False)
    return a


def heatwave():
    a = Art()
    r, th = polar(36, 20)
    bg(
        a,
        '6e1420 a82a1c dd5a1c ff962a ffcf55 fff6c8',
        1.1 - r * 0.0235 + np.where(np.sin(Y * 0.8 + np.sin(X * 0.16) * 2.2) > 0.72, 0.07, 0),
    )
    a.part(flat(r < 10.5), hx('ffe98a fffbe0'), 0, 0, tex=0.95 - r * 0.05, edge=False)
    for base, amp, sd, f, ramp, ln, k in (
        (46, 17, 3, 0.42, '8e1a16 c23a16 ea6a1c', (110, 20, 24), 0.02),
        (56, 19, 9, 0.36, 'b52412 ee5a16 ff9226 ffc642', (120, 20, 18), 0.03),
        (68, 22, 5, 0.3, 'd8401a ff7a1c ffb32e ffe163 fffbd2', (140, 26, 16), 0.03),
    ):
        e = flames(base, amp, sd, f)
        a.part(flat(Y > e), hx(ramp), 0, 0, tex=0.06 + (Y - e) * k + 0.0, line=ln)
    for px, py, g, sz in ((12, 64, 10, 8), (30, 70, -14, 9), (50, 67, 20, 9.5), (66, 62, -5, 7)):
        x, y = rot(px, py, g)
        a.part(
            poly(
                x,
                y,
                [(-sz, 3), (-sz * 0.6, -sz * 0.5), (sz * 0.2, -sz * 0.7), (sz, 0), (sz * 0.8, 9), (-sz, 9)],
                2.5,
                0.9,
            ),
            hx('1a0d16 2e161c 552620 9a4426'),
            1.0,
            -0.05,
        )
    return a


def ram():
    a = Art()
    ix, iy = 34, 32
    r, th = polar(ix, iy)
    bg(
        a,
        '0c1024 141c3e 20305f 365089',
        0.5 - np.hypot(X - 36, Y - 36) * 0.012 + np.where(np.sin(th * 13 + 1) > 0.6, 0.1, 0),
    )
    B = hx('0b1c70 103fb8 1561e6 3a90fb 8cc6ff')
    E = [-2.5, -1.1, 0.25, 1.45, 2.75]
    dist = np.full_like(X, 1e9)
    rng = np.random.default_rng(12)
    for t0 in E:
        rad = np.linspace(4, 40, 7)
        ang = t0 + np.array([0, 0.16, -0.12, 0.13, -0.1, 0.1, 0]) * rng.choice([-1, 1])
        P = np.c_[ix + rad * np.cos(ang), iy + rad * np.sin(ang)]
        for p, q in zip(P, P[1:]):
            e = q - p
            t = np.clip(((X - p[0]) * e[0] + (Y - p[1]) * e[1]) / (e @ e), 0, 1)
            dist = np.minimum(dist, np.hypot(X - p[0] - e[0] * t, Y - p[1] - e[1] * t))
    k = np.digitize(th, E) % 5
    off = [(-1.5, 1), (-0.4, -1.8), (1.8, -0.8), (1.6, 1.6), (-0.6, 2)]
    tone = [0.05, 0.0, -0.03, -0.07, 0.03]
    for i in range(5):
        x, y = rot(36 + off[i][0], 38 + off[i][1], 6)
        d = np.hypot(x / 25.5, y / 28.5)
        c = (k == i) & (dist > 1.1)
        a.part(
            (d < 1, np.sqrt(np.clip(1.6 - d * d, 0, None)) * 12),
            B,
            0.95,
            -0.1 + tone[i],
            0.2,
            clip=c,
            line=(14, 14, 44),
        )
        a.part(
            ((d < 1) & (d > 0.77), ring(x, y, 0, 0, 22.6, 25.2, 3.5)[1]),
            SILVER,
            1.0,
            -0.05 + tone[i],
            0.3,
            clip=c,
            edge=False,
        )
        a.part(flat(np.abs(d - 0.755) < 0.022), [(12, 20, 70)], 0, 0.5, clip=c, edge=False)
        for t in np.arange(0, 6.28, np.pi / 4):
            a.part(
                ball(x, y, 22.6 * np.cos(t), 25.2 * np.sin(t), 2), BRASS, 1.0, 0.05, 0.3, clip=c, edge=False
            )
    a.part(flat((dist < 0.95) & (r < 25)), hx('ff8a24 ffc846 fff0a0'), 0, 0, tex=1.0 - r / 26, edge=False)
    sp = 13.5 * (0.42 + 0.58 * np.abs(np.cos(th * 4 + 0.3)) ** 3)
    a.part(
        flat(r < sp), hx('ffb52e ffe463 fff8cf ffffff'), 0, 0, tex=1.15 - r / sp * 0.75, line=(214, 92, 26)
    )
    for px, py, g, sz, rp in (
        (13, 13, 20, 4, B),
        (59, 10, 50, 4.4, SILVER),
        (12, 62, -20, 3.6, SILVER),
        (61, 63, 10, 4, B),
    ):
        a.part(
            poly(
                *rot(px, py, g),
                [(-sz, -sz * 0.3), (sz * 0.3, -sz), (sz, sz * 0.4), (-sz * 0.3, sz * 0.8)],
                1.5,
                0.8,
            ),
            rp,
            0.95,
            0.05,
        )
    return a


def back(name):
    """物件后面的底景：只有一种色调，中间亮、四角暗，花纹压得很淡，不和前面的物件抢。"""
    ramp, kind = BACKS[name]
    a = Art()
    r, th = polar(36, 35)
    lum = 0.74 - r * 0.0155
    if kind in ('rays', 'embers'):
        lum = lum + np.where(np.sin(th * 11 + np.sin(th * 3) * 1.5) > 0.35, 0.11, 0) * np.clip(
            (r - 8) / 14, 0, 1
        )
    if kind == 'slash':
        u = X * 0.5 + Y * 0.87
        v = X * 0.87 - Y * 0.5
        for c, l in ((38, 30), (50, 40), (62, 30)):
            lum = lum + np.where(
                np.abs(u - c) < 3.2 * np.sqrt(np.clip(1 - ((v - 13) / l) ** 2, 0, 1)), 0.17, 0
            )
    if kind == 'moon':
        lum = np.where(
            np.hypot(X - 36, Y - 31) < 22,
            0.74 - 0.006 * np.hypot(X - 30, Y - 24),
            0.42 - np.abs(Y - 31) * 0.006,
        )
        lum = lum - np.where(np.sin(Y * 0.42 + np.sin(X * 0.13) * 1.6) > 0.86, 0.13, 0)
    if kind == 'wind':
        lum = lum + np.where(np.sin(Y * 0.62 + np.sin(X * 0.07 + 1) * 2.4) > 0.72, 0.12, 0)
    if kind == 'strata':
        lum = (
            0.2
            + Y * 0.0095
            + np.where(np.sin(Y * 0.5 + np.sin(X * 0.15) * 1.2 + X * 0.05) > 0.5, -0.09, 0)
            - np.abs(X - 36) * 0.004
        )
    if kind == 'dusk':
        lum = np.where(Y < 50, 0.28 + Y * 0.0125, 0.3 - (Y - 50) * 0.008) + np.where(
            (np.sin(Y * 0.8 + np.sin(X * 0.1) * 1.4) > 0.8) & (Y < 46), -0.1, 0
        )
    if kind == 'grid':
        lum = lum + np.where((X % 8 < 1) | (Y % 8 < 1), 0.1, 0)
    if kind == 'rings':
        lum = (
            lum
            + np.where(r % 9 < 1.2, 0.12, 0)
            + np.where(
                (np.abs(((th / (np.pi / 6)) + 0.5) % 1 - 0.5) * (np.pi / 6) * r < 0.8) & (r > 27) & (r < 34),
                0.2,
                0,
            )
        )
    bg(a, ramp, np.clip(lum, 0.02, 0.97))
    g = np.random.default_rng(sum(map(ord, name)))
    if kind in ('moon', 'grid', 'embers'):
        for _ in range(9):
            t = g.uniform(0, 6.28)
            d = g.uniform(27, 36)
            px, py = 36 + d * np.cos(t) * 0.8, 35 + d * np.sin(t)
            c = ramp.split()[-1]
            a.part(flat((np.abs(X - px) < 0.9) & (np.abs(Y - py) < 0.9)), hx(c), 0, 0.5, edge=False)
    return a


BACKS = dict(
    claw=('1d0a14 3a1020 5f1a28 8f2c30 c4543c', 'slash'),
    guard=('1b1526 33243a 5a3c40 8f6642 c89a52', 'rays'),
    block=('0d1730 152a50 20487a 3574a6 6cb0d4', 'rays'),
    fireball=('100b1e 1e1230 36193f 58234a 84304c', 'embers'),
    rock=('20130e 3b2418 5e3c24 8a5f34 b88f50', 'strata'),
    charm=('130e2a 221a48 382c70 584898 8a78c4', 'moon'),
    shade=('08161e 0d2a32 144650 266e76 5caca6', 'moon'),
    step=('0c241e 144034 226448 45945c 8cc47c', 'wind'),
    wall=('260e18 4c1a20 7e3026 b65c30 e09c50', 'dusk'),
    prank=('101e0e 1e3c18 3a6426 6a8e32 a8b850', 'rays'),
    night=('080a1c 101634 1c2850 30447a 6078b0', 'moon'),
    mend=('08201f 0e3a33 17604a 278c60 5cb886', 'grid'),
    rush=('0a1230 10224e 1a3a7c 2c62aa 5e9cd8', 'rings'),
    cannon=('1d0b18 3a0f1e 66191e 9c301c d0601f', 'rays'),
)

#: 整张都是画的牌，前面不再叠图案。
FULL = {'flurry': flurry, 'sweep': sweep, 'mirage': mirage, 'heatwave': heatwave, 'ram': ram}
IDS = [*FULL, *BACKS]


def scene(name: str) -> Image.Image:
    art = FULL[name]() if name in FULL else back(name)
    return art.image().crop((8, 0, 64, 72))
