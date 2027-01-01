"""每张牌的招式图案：46×46 的像素画，全部由代码画出，不取自任何素材。

画法只有两种：实物用 solid（左上受光、右下背光），火焰、光、气一类用 glow（从外到里逐层变亮）。
最后统一描一圈深色边，放在任何底色上都看得清。敌人牌上出招的敌人在右上，所以招式一律朝左下打。
"""
from __future__ import annotations

import math
from collections.abc import Callable, Iterable

import numpy as np
from PIL import Image, ImageDraw

SIZE = 46
Mask = np.ndarray
Point = tuple[float, float]

INK = '#171321'
WHITE = '#ffffff'
CREAM = '#fff3b8'
YELLOW = '#ffd033'
ORANGE = '#ff8a2a'
RED = '#e2412c'
CRIMSON = '#a3172e'
STEEL = ('#5d6a86', '#a9b6cf', '#eef3fb')
GOLD = ('#a8650f', '#f2b429', '#ffe890')
SKY = ('#1d5fb0', '#5fb0f2', '#d6f0ff')
PAPER = ('#c9b78f', '#f7edd2', '#ffffff')
STONE = ('#5c5148', '#9a8b7a', '#d0c4b2')
WOOD = ('#6b3b17', '#a9652c', '#d99a55')
JADE = ('#13754f', '#3cc487', '#c8f7dc')
VIOLET = ('#4b2a94', '#8a5be0', '#d9c2ff')
NIGHT = ('#1b1430', '#3a2a63', '#6d53ab')
FIRE = (CRIMSON, RED, ORANGE, YELLOW, CREAM)
HELL = ('#3b0c2e', '#7d1238', '#d3262c', ORANGE, YELLOW)
FOX = ('#27379c', '#4f6bea', '#8fb4ff', '#e6f2ff')
HOLY = ('#e8a21c', YELLOW, CREAM, WHITE)
CURSE = ('#3a1f7a', '#7d4fd6', '#c39bff', '#f6ecff')
DUSK = ('#2b1147', '#5b2a86', '#a566d6')
VENOM = ('#3a0d3f', '#8a1f7c', '#e0489f', '#ff8fd8', '#ffe3f6')
GUN = ('#2a2f40', '#667089', '#c7d2e6')
FROST = ('#2a78c8', '#7cc6f7', '#d6f0ff', WHITE)

YY, XX = np.mgrid[0:SIZE, 0:SIZE]
XX = XX + 0.5
YY = YY + 0.5


# ---------- 形状：都返回同样大小的布尔矩阵 ----------
def disc(x: float, y: float, rx: float, ry: float | None = None, turn: float = 0) -> Mask:
    ry = rx if ry is None else ry
    if min(rx, ry) <= 0:
        return np.zeros((SIZE, SIZE), bool)
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    dx, dy = XX - x, YY - y
    return ((dx * c + dy * s) / rx) ** 2 + ((dy * c - dx * s) / ry) ** 2 <= 1


def poly(points: Iterable[Point]) -> Mask:
    # 放大四倍画再取样，斜边的台阶比直接画更均匀。
    k = 4
    image = Image.new('L', (SIZE * k, SIZE * k))
    ImageDraw.Draw(image).polygon([(x * k, y * k) for x, y in points], fill=255)
    big = np.asarray(image, dtype=np.float32).reshape(SIZE, k, SIZE, k).mean(axis=(1, 3))
    return big >= 128


def turned(points: Iterable[Point], angle: float, about: Point) -> list[Point]:
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    ax, ay = about
    return [(ax + (x - ax) * c - (y - ay) * s, ay + (x - ax) * s + (y - ay) * c) for x, y in points]


def rect(x: float, y: float, w: float, h: float, turn: float = 0, about: Point | None = None) -> Mask:
    corners = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
    return poly(turned(corners, turn, about or (x + w / 2, y + h / 2)))


def curve(*points: Point, steps: int = 60) -> list[Point]:
    """贝塞尔曲线上的点，控制点数量不限。"""
    result = []
    for i in range(steps + 1):
        t = i / steps
        level = list(points)
        while len(level) > 1:
            level = [
                (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
                for a, b in zip(level, level[1:])
            ]
        result.append(level[0])
    return result


def stroke(points: list[Point], width: float | Callable[[float], float]) -> Mask:
    """沿一串点画线；width 给函数时按 0～1 的进度变化粗细。"""
    result = np.zeros((SIZE, SIZE), bool)
    for i, (x, y) in enumerate(points):
        size = width(i / max(1, len(points) - 1)) if callable(width) else width
        if size > 0.3:
            result |= disc(x, y, size / 2)
    return result


def line(a: Point, b: Point, width: float | Callable[[float], float]) -> Mask:
    return stroke(curve(a, b), width)


def swell(width: float, power: float = 1) -> Callable[[float], float]:
    """两头尖、中间粗。"""
    return lambda t: width * math.sin(math.pi * t) ** power


def taper(start: float, end: float) -> Callable[[float], float]:
    return lambda t: start + (end - start) * t


def ring(x: float, y: float, r: float, width: float) -> Mask:
    return disc(x, y, r) & ~disc(x, y, r - width)


def arc(x: float, y: float, r: float, width: float | Callable[[float], float], start: float, end: float) -> Mask:
    points = []
    for i in range(81):
        a = math.radians(start + (end - start) * i / 80)
        points.append((x + math.cos(a) * r, y + math.sin(a) * r))
    return stroke(points, width)


def star(x: float, y: float, outer: float, inner: float, count: int, turn: float = 0) -> Mask:
    points = []
    for i in range(count * 2):
        a = math.radians(turn) + math.pi * i / count - math.pi / 2
        r = inner if i % 2 else outer
        points.append((x + math.cos(a) * r, y + math.sin(a) * r))
    return poly(points)


def spark(x: float, y: float, r: float) -> Mask:
    """四角星的小闪光。"""
    return star(x, y, r, r * 0.28, 4)


def blade(x: float, y: float, length: float, width: float, turn: float) -> Mask:
    """两头尖的叶片形，turn 为 0 时竖着。"""
    a, b = (x, y - length / 2), (x, y + length / 2)
    left, right = (x - width, y), (x + width, y)
    side = curve(a, left, b, steps=24) + curve(b, right, a, steps=24)
    return poly(turned(side, turn, (x, y)))


def kite(x: float, y: float, w: float, h: float) -> Mask:
    """上平下尖的盾形。"""
    top, side = y - h / 2, y - h / 2 + h * 0.45
    left = curve((x - w / 2, side), (x - w / 2, y + h * 0.3), (x, y + h / 2), steps=24)
    right = curve((x, y + h / 2), (x + w / 2, y + h * 0.3), (x + w / 2, side), steps=24)
    crown = [(x + w / 2, top + 2), (x, top - 1), (x - w / 2, top + 2)]
    return poly(left + right + crown)


def flame(x: float, y: float, size: float, lean: float = 0) -> Mask:
    """一簇火苗：底部在 (x, y)，高约 size，lean 让尖端偏向一边。"""
    s = size
    body = disc(x, y - s * 0.3, s * 0.34, s * 0.31)
    tip = stroke(
        curve((x, y - s * 0.3), (x - s * 0.24, y - s * 0.68), (x + lean, y - s * 1.02)),
        taper(s * 0.64, 0.6),
    )
    left = stroke(
        curve((x - s * 0.16, y - s * 0.26), (x - s * 0.46, y - s * 0.4), (x - s * 0.34, y - s * 0.74)),
        taper(s * 0.36, 0.6),
    )
    right = stroke(
        curve((x + s * 0.16, y - s * 0.24), (x + s * 0.46, y - s * 0.36), (x + s * 0.38, y - s * 0.66)),
        taper(s * 0.36, 0.6),
    )
    return body | tip | left | right


# ---------- 上色 ----------
def shift(mask: Mask, dx: int, dy: int) -> Mask:
    result = np.zeros_like(mask)
    h, w = mask.shape
    result[max(0, dy) : h + min(0, dy), max(0, dx) : w + min(0, dx)] = mask[
        max(0, -dy) : h + min(0, -dy), max(0, -dx) : w + min(0, -dx)
    ]
    return result


def shrink(mask: Mask, steps: float = 1) -> Mask:
    """向内收 steps 像素；边界外算空，隔一步带上斜角，收出来接近圆角。"""
    for i in range(int(steps)):
        next_ = mask & shift(mask, 1, 0) & shift(mask, -1, 0) & shift(mask, 0, 1) & shift(mask, 0, -1)
        if i % 2:
            next_ &= shift(mask, 1, 1) & shift(mask, -1, -1) & shift(mask, 1, -1) & shift(mask, -1, 1)
        mask = next_
    return mask


def rgb(color: str) -> tuple[int, int, int, int]:
    return (int(color[1:3], 16), int(color[3:5], 16), int(color[5:7], 16), 255)


class Art:
    def __init__(self) -> None:
        self.px = np.zeros((SIZE, SIZE, 4), np.uint8)

    @property
    def mask(self) -> Mask:
        return self.px[..., 3] > 0

    def fill(self, mask: Mask, color: str) -> 'Art':
        self.px[mask] = rgb(color)
        return self

    def solid(self, mask: Mask, ramp: tuple[str, str, str], depth: int = 2, edge: bool = True) -> 'Art':
        """实物：暗、中、亮三色，先描边把它和后面的东西分开。"""
        if edge:
            self.rim(mask)
        dark, mid, light = ramp
        self.fill(mask, mid)
        self.fill(mask & ~shift(mask, -depth, -depth), dark)
        self.fill(mask & ~shift(mask, depth, depth), light)
        return self

    def glow(self, mask: Mask, colors: Iterable[str], step: float = 2, edge: bool = True) -> 'Art':
        """发光的东西：从外到里逐层换色。"""
        if edge:
            self.rim(mask)
        for color in colors:
            self.fill(mask, color)
            mask = shrink(mask, step)
        return self

    def rim(self, mask: Mask, color: str = INK) -> 'Art':
        """在形状外面描一圈边。"""
        around = shift(mask, 1, 0) | shift(mask, -1, 0) | shift(mask, 0, 1) | shift(mask, 0, -1)
        return self.fill(around & ~mask, color)

    def erase(self, mask: Mask) -> 'Art':
        self.px[mask] = 0
        return self

    def image(self) -> Image.Image:
        self.rim(self.mask)
        return Image.fromarray(self.px)


MOTIFS: dict[str, Callable[[], Art]] = {}


def motif(name: str):
    def keep(draw: Callable[[], Art]) -> Callable[[], Art]:
        MOTIFS[name] = draw
        return draw

    return keep


# ---------- 反复用到的物件 ----------
def talisman(a: Art, x: float, y: float, w: float, h: float, turn: float, ink: str = CRIMSON, ramp=PAPER) -> None:
    """一张符纸：中间一列符文。"""
    centre = (x, y)
    a.solid(rect(x - w / 2, y - h / 2, w, h, turn), ramp, 1)
    k = w / 16

    def mark(px: float, py: float, pw: float, ph: float) -> None:
        a.fill(rect(x + px * k, y + py * k, pw * k, ph * k, turn, centre), ink)

    scale = h / w
    mark(-4.5, -5.4 * scale, 9, 2.2)
    mark(-1.1, -6.6 * scale, 2.4, 12 * scale)
    mark(-4.5, -1.6 * scale, 2.2, 5)
    mark(2.5, -1.6 * scale, 2.2, 5)
    mark(-4.5, 3.4 * scale, 9, 2.2)


def burst(a: Art, x: float, y: float, r: float, colors=(ORANGE, YELLOW, WHITE), count: int = 8, turn: float = 8) -> None:
    """打中的瞬间炸开的光。"""
    a.rim(star(x, y, r, r * 0.52, count, turn))
    for i, color in enumerate(colors):
        k = 1 - i * 0.27
        a.fill(star(x, y, r * k, r * 0.52 * k, count, turn), color)


def fist(a: Art, x: float, y: float, s: float, ramp) -> None:
    """朝左下打出的拳头。"""
    a.solid(rect(x - s * 0.1, y - s * 1.05, s * 1.1, s * 0.9, 40, (x, y)), ramp)
    a.solid(disc(x, y, s * 0.86, s * 0.78, -40), ramp)
    for i in range(4):
        fx, fy = turned([(x - s * 0.6 + i * s * 0.4, y + s * 0.42)], 40, (x, y))[0]
        a.solid(disc(fx, fy, s * 0.27, s * 0.34, 40), ramp, 1)
    tx, ty = turned([(x + s * 0.42, y - s * 0.06)], 40, (x, y))[0]
    a.solid(disc(tx, ty, s * 0.42, s * 0.22, 70), ramp, 1)


# ---------- 起始牌 ----------
@motif('claw')
def _() -> Art:
    a = Art()
    for lane in (-1, 0, 1):
        x, y = 23 + lane * 11, 23 + lane * 3
        side = stroke(curve((x + 14, y - 22), (x + 6, y + 4), (x - 14, y + 20)), swell(9 if lane == 0 else 7.5))
        a.glow(side, (YELLOW, WHITE), 1)
    return a


@motif('guard')
def _() -> Art:
    a = Art()
    a.solid(disc(22, 24, 19), STEEL)
    a.solid(disc(22, 24, 13.5), SKY)
    a.solid(disc(22, 24, 5), STEEL, 1)
    return a


@motif('block')
def _() -> Art:
    a = Art()
    a.solid(kite(23, 23, 36, 42), STEEL)
    inner = kite(23, 22.5, 27, 32)
    a.solid(inner, SKY)
    a.fill(inner & (rect(20, 0, 6, 46) | rect(0, 15, 46, 6)), WHITE)
    a.fill(inner & (rect(24, 0, 2, 46) | rect(0, 19, 46, 2)), STEEL[1])
    return a


@motif('fireball')
def _() -> Art:
    a = Art()
    tail = stroke(curve((17, 29), (30, 20), (44, 3)), taper(24, 1))
    tail |= stroke(curve((22, 34), (36, 30), (45, 17)), taper(15, 1))
    tail |= stroke(curve((12, 22), (17, 10), (31, 1)), taper(14, 1))
    a.glow(disc(17, 29, 15.5) | tail, FIRE[1:], 2.6)
    a.fill(disc(15, 31, 6), WHITE)
    return a


@motif('rock')
def _() -> Art:
    a = Art()
    burst(a, 13, 34, 13)
    body = poly([(14, 20), (22, 8), (35, 6), (43, 16), (42, 30), (32, 38), (20, 34)])
    a.solid(body, STONE, 3)
    crack = stroke([*curve((14, 30), (22, 25)), *curve((22, 25), (25, 28)), *curve((25, 28), (34, 14))], taper(3.6, 1))
    a.fill(body & crack, INK)
    a.solid(poly([(4, 18), (10, 14), (11, 21)]), STONE, 1)
    a.solid(poly([(27, 41), (34, 40), (30, 45)]), STONE, 1)
    return a


@motif('charm')
def _() -> Art:
    a = Art()
    a.glow(disc(22, 24, 20), CURSE[:3], 3)
    talisman(a, 22, 23, 21, 37, -14)
    return a


def fox_head(x: float, y: float, s: float) -> Mask:
    """狐狸头的剪影：两只大耳朵，尖下巴。"""
    pts = [(-1, -1.25), (-0.42, -0.5), (0.42, -0.5), (1, -1.25), (0.98, -0.05), (0.42, 0.55), (0, 1.05), (-0.42, 0.55), (-0.98, -0.05)]
    return poly([(x + px * s, y + py * s) for px, py in pts])


@motif('shade')
def _() -> Art:
    a = Art()
    a.glow(fox_head(32, 18, 13), (VIOLET[2],))
    a.glow(fox_head(27, 21, 15), (VIOLET[1],))
    a.solid(fox_head(20, 25, 18), NIGHT)
    for side in (-1, 1):
        a.fill(blade(20 + side * 7, 24, 9, 4.4, 90 - side * 28), '#7be9f4')
        a.fill(blade(20 + side * 7, 24, 5, 2, 90 - side * 28), WHITE)
    return a


# ---------- 通用牌 ----------
@motif('step')
def _() -> Art:
    a = Art()
    for y, x0, x1 in ((9, 16, 44), (22, 30, 45), (36, 27, 44)):
        a.glow(line((x0, y), (x1, y - 3), taper(4.5, 1)), (FROST[1], WHITE), 1)

    def paw(x: float, y: float, s: float) -> None:
        a.solid(disc(x, y + s * 0.3, s * 0.62, s * 0.5), FROST[1:], 1)
        for i, (px, py) in enumerate(((-0.72, -0.18), (-0.27, -0.62), (0.27, -0.62), (0.72, -0.18))):
            a.solid(disc(x + px * s, y + py * s, s * 0.24, s * 0.3), FROST[1:], 1)

    paw(13, 33, 12)
    paw(27, 15, 10)
    return a


@motif('cannon')
def _() -> Art:
    a = Art()
    burst(a, 20, 26, 23, count=11)
    fist(a, 23, 23, 14, ('#b8443a', '#ff9d6b', '#ffe3cd'))
    return a


@motif('flurry')
def _() -> Art:
    a = Art()
    burst(a, 35, 11, 10, count=7)
    burst(a, 26, 32, 12, count=8, turn=20)
    burst(a, 12, 15, 13, count=8)
    return a


@motif('sweep')
def _() -> Art:
    a = Art()
    big = disc(24, 15, 25, 24) & ~disc(27, 7, 25, 21)
    a.glow(big, (FROST[1], FROST[2], WHITE), 2)
    a.glow(spark(7, 9, 6), (WHITE,))
    a.glow(spark(38, 41, 5), (WHITE,))
    return a


@motif('wall')
def _() -> Art:
    a = Art()
    for row in range(3):
        for col in range(3):
            x = 2 + col * 14.5 - (7 if row % 2 else 0)
            for left in (x, x + 43.5):
                brick = rect(left, 5 + row * 13, 13.5, 12) & (XX > 2) & (XX < 44)
                if brick.any():
                    a.solid(brick, ('#4d5a75', '#8997b3', '#ccd6e8'), 2)
    for x, y in ((6, 9), (40, 9), (6, 39), (40, 39)):
        a.fill(disc(x, y, 1.6), INK)
    return a


@motif('rush')
def _() -> Art:
    a = Art()
    for y, x0 in ((10, 33), (21, 37), (32, 34)):
        a.glow(line((x0, y), (45, y), taper(4, 1.5)), (YELLOW, WHITE), 1)
    a.solid(rect(16, 1, 8, 8), GOLD)
    a.solid(disc(20, 26, 18), GOLD)
    a.solid(disc(20, 26, 13), PAPER, 1)
    a.fill(line((20, 26), (20, 16), 3), INK)
    a.fill(line((20, 26), (13, 30), 3), RED)
    a.fill(disc(20, 26, 2.4), INK)
    return a


@motif('ram')
def _() -> Art:
    a = Art()
    shield = kite(24, 22, 34, 40)
    gap = stroke([*curve((29, -2), (22, 12)), *curve((22, 12), (28, 20)), *curve((28, 20), (19, 32)), *curve((19, 32), (24, 46))], 4.5)
    left, right = shield & ~gap & (XX < 25), shield & ~gap & (XX >= 25)
    # 裂缝左右两半分开画，中间露出光。
    a.fill(shield, YELLOW)
    halves = shield & ~gap
    a.solid(halves, STEEL)
    burst(a, 12, 33, 12, count=8)
    return a


@motif('mend')
def _() -> Art:
    a = Art()

    def plus(x: float, y: float, s: float) -> None:
        a.solid(rect(x - s * 0.34, y - s, s * 0.68, s * 2) | rect(x - s, y - s * 0.34, s * 2, s * 0.68), JADE, 2 if s > 8 else 1)

    plus(19, 26, 17)
    plus(38, 10, 6)
    a.glow(spark(38, 36, 6), (WHITE,))
    a.glow(spark(5, 6, 5), (WHITE,))
    return a


def sword(a: Art, tip: Point, hilt: Point, width: float, ramp=STEEL, guard_=GOLD) -> None:
    dx, dy = hilt[0] - tip[0], hilt[1] - tip[1]
    long = math.hypot(dx, dy)
    ux, uy = dx / long, dy / long
    nx, ny = -uy, ux
    neck = (hilt[0] - ux * long * 0.24, hilt[1] - uy * long * 0.24)
    shoulder = (tip[0] + ux * width, tip[1] + uy * width)
    w = width / 2
    a.solid(line(neck, hilt, width * 0.55), WOOD, 1)
    a.solid(
        poly([tip, (shoulder[0] + nx * w, shoulder[1] + ny * w), (neck[0] + nx * w, neck[1] + ny * w), (neck[0] - nx * w, neck[1] - ny * w), (shoulder[0] - nx * w, shoulder[1] - ny * w)]),
        ramp,
        max(1, round(width / 4)),
    )
    a.solid(line((neck[0] + nx * width, neck[1] + ny * width), (neck[0] - nx * width, neck[1] - ny * width), width * 0.55), guard_, 1)


@motif('brace')
def _() -> Art:
    a = Art()
    sword(a, (3, 43), (44, 3), 8)
    a.solid(disc(29, 30, 14.5), STEEL)
    a.solid(disc(29, 30, 9.5), SKY)
    a.solid(disc(29, 30, 3.5), STEEL, 1)
    return a


# ---------- 红莲骑士兽：圣盾与圣枪 ----------
def aegis(a: Art, x: float, y: float, r: float, squash: float = 1, turn: float = 0) -> None:
    """红莲骑士兽的圆盾：白面、金边、红色三角与圆环。"""
    a.solid(disc(x, y, r * squash, r, turn), GOLD)
    a.solid(disc(x, y, r * 0.8 * squash, r * 0.8, turn), STEEL, 2 if r > 12 else 1)

    def tri(size: float, flip: int) -> Mask:
        pts = [(x + math.sin(math.radians(i * 120)) * size * squash, y - flip * math.cos(math.radians(i * 120)) * size) for i in range(3)]
        return poly(turned(pts, turn, (x, y)))

    if r > 16:
        a.fill(disc(x, y, r * 0.6 * squash, r * 0.6, turn) & ~disc(x, y, r * 0.47 * squash, r * 0.47, turn), RED)
        a.fill(tri(r * 0.36, -1), RED)
    else:
        a.fill(tri(r * 0.5, -1), RED)


def lance_shape(a: Art, tip: Point, butt: Point, width: float) -> None:
    """圣枪：长圆锥枪头，后端一圈护手。"""
    dx, dy = butt[0] - tip[0], butt[1] - tip[1]
    long = math.hypot(dx, dy)
    ux, uy = dx / long, dy / long
    nx, ny = -uy, ux
    neck = (tip[0] + ux * long * 0.72, tip[1] + uy * long * 0.72)
    a.solid(line(neck, butt, width * 0.3), WOOD, 1)
    w = width / 2
    cone = poly([tip, (neck[0] + nx * w, neck[1] + ny * w), (neck[0] - nx * w, neck[1] - ny * w)])
    a.solid(cone, STEEL, 2)
    a.solid(line((neck[0] + nx * w * 1.25, neck[1] + ny * w * 1.25), (neck[0] - nx * w * 1.25, neck[1] - ny * w * 1.25), width * 0.42), GOLD, 1)


@motif('aegis')
def _() -> Art:
    a = Art()
    aegis(a, 22.5, 23.5, 20)
    a.glow(spark(9, 9, 7), (WHITE,))
    return a


@motif('lance')
def _() -> Art:
    a = Art()
    for p, q in (((17, 7), (34, 0)), ((30, 42), (45, 26))):
        a.glow(line(p, q, swell(4)), (YELLOW, WHITE), 1)
    lance_shape(a, (0, 45), (45, 1), 17)
    return a


@motif('riposte')
def _() -> Art:
    a = Art()
    back = arc(24, 24, 19, taper(8, 5), -70, 105)
    head = poly([(8, 41), (24, 31), (25, 46)])
    a.glow(back | head, (ORANGE, YELLOW, WHITE), 1)
    aegis(a, 16, 19, 15)
    return a


@motif('stance')
def _() -> Art:
    a = Art()
    lance_shape(a, (44, 45), (3, 3), 11)
    lance_shape(a, (2, 45), (43, 3), 11)
    a.glow(spark(23, 25, 9), (YELLOW, WHITE), 1)
    return a


@motif('provoke')
def _() -> Art:
    a = Art()
    bubble = disc(23, 20, 21, 16.5) | poly([(8, 30), (4, 44), (21, 34)])
    a.solid(bubble, PAPER)
    # 漫画里的青筋。
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        x, y = 23 + sx * 3.2, 20 + sy * 3.2
        a.fill(stroke(curve((x, y + sy * 7), (x, y), (x + sx * 7.5, y)), 3.6), RED)
    return a


@motif('verdict')
def _() -> Art:
    a = Art()
    a.glow(poly([(12, 0), (34, 0), (43, 46), (3, 46)]), (YELLOW, CREAM), 3)
    sword(a, (23, 45), (23, 0), 12)
    a.glow(spark(8, 20, 6), (WHITE,))
    a.glow(spark(39, 29, 5), (WHITE,))
    return a


# ---------- 灭世魔龙兽：火与引爆 ----------
@motif('hellfire')
def _() -> Art:
    a = Art()
    a.glow(flame(11, 44, 26, -4) | flame(35, 44, 28, 4), HELL, 2)
    a.glow(flame(23, 45, 43, 3), HELL, 2.4)
    # 火里的一张脸。
    for side in (-1, 1):
        a.fill(poly([(23 + side * 2, 32), (23 + side * 8, 27), (23 + side * 8, 33)]), INK)
    a.fill(poly([(16, 37), (30, 37), (27, 41), (23, 39), (19, 41)]), INK)
    return a


@motif('detonate')
def _() -> Art:
    a = Art()
    blast = np.zeros((SIZE, SIZE), bool)
    for i in range(9):
        x, y = turned([(23, 9)], i * 40, (23, 23))[0]
        blast |= disc(x, y, 9.5 if i % 2 else 8)
    a.glow(blast | disc(23, 23, 15), (CRIMSON, RED, ORANGE, YELLOW, WHITE), 2.6)
    for x, y in ((4, 5), (42, 8), (41, 41), (6, 41)):
        a.solid(disc(x, y, 3), STONE, 1)
    return a


@motif('heatwave')
def _() -> Art:
    a = Art()
    for i, (y, w) in enumerate(((9, 7), (23, 9), (37, 7))):
        wave = [(x * 0.5, y + math.sin((x * 0.5 + i * 7) / 46 * math.pi * 3.2) * 5) for x in range(-4, 98)]
        a.glow(stroke(wave, w), (RED, ORANGE, YELLOW), 1)
    return a


@motif('amplify')
def _() -> Art:
    a = Art()
    a.glow(flame(12, 45, 22, -2), FIRE[1:], 1.6)
    a.glow(flame(31, 45, 41, 2), FIRE[1:], 2.6)
    a.solid(poly([(12, 1), (22, 11), (16, 11), (16, 18), (8, 18), (8, 11), (2, 11)]), JADE, 1)
    return a


@motif('overheat')
def _() -> Art:
    a = Art()
    a.glow(flame(8, 20, 19, -3) | flame(38, 20, 19, 3), FIRE[1:], 1.6)
    a.solid(disc(23, 27, 18), STEEL)
    a.solid(disc(23, 27, 13.5), PAPER, 1)
    zone = arc(23, 27, 10, 4, -65, 35)
    a.fill(zone, RED)
    a.fill(arc(23, 27, 10, 3, -215, -80), '#8d8da6')
    a.fill(line((23, 28), (32, 23), 3.2), INK)
    a.fill(disc(23, 28, 3), INK)
    return a


@motif('devour')
def _() -> Art:
    a = Art()
    # 张开的大嘴从左边咬住火。
    jaw = ('#2c1a22', '#7d2336', '#c85a5a')
    upper = poly([(0, 2), (24, 3), (42, 13), (44, 20), (26, 19), (10, 22), (0, 22)])
    lower = poly([(0, 45), (22, 45), (38, 38), (42, 31), (26, 32), (10, 28), (0, 28)])
    a.fill(poly([(0, 10), (30, 14), (30, 36), (0, 38)]), '#3b0c2e')
    a.glow(flame(33, 39, 31, -5), FIRE[1:], 2)
    a.solid(upper, jaw, 3)
    a.solid(lower, jaw, 3)
    for x, y in ((38, 18), (28, 18), (18, 20)):
        a.solid(poly([(x - 4, y), (x + 4, y), (x, y + 8)]), PAPER, 1)
    for x, y in ((36, 33), (26, 32), (16, 31)):
        a.solid(poly([(x - 4, y), (x + 4, y), (x, y - 7)]), PAPER, 1)
    a.fill(disc(22, 9, 2.6), YELLOW)
    return a


# ---------- 沙古牙兽：符与法器 ----------
@motif('twinseal')
def _() -> Art:
    a = Art()
    talisman(a, 31, 21, 17, 33, 20, VIOLET[0])
    talisman(a, 16, 25, 17, 33, -16)
    return a


@motif('release')
def _() -> Art:
    a = Art()
    burst(a, 23, 23, 23, (VIOLET[1], VIOLET[2], WHITE), count=10)
    for dx, dy, turn, keep in ((-8, -4, -26, YY - XX * 0.35 < 14), (8, 6, -8, YY - XX * 0.35 >= 14)):
        half = Art()
        talisman(half, 23, 23, 19, 34, -14)
        half.erase(~keep)
        moved = Image.fromarray(half.px).rotate(-turn / 2, Image.NEAREST)
        layer = np.asarray(moved)
        placed = np.zeros_like(a.px)
        for channel in range(4):
            placed[..., channel] = shift(layer[..., channel], dx, dy)
        solid = placed[..., 3] > 0
        a.rim(solid)
        a.px[solid] = placed[solid]
    return a


@motif('foxfire')
def _() -> Art:
    a = Art()
    a.glow(flame(36, 22, 21, 3), FOX, 1.6)
    a.glow(flame(9, 21, 19, 2), FOX, 1.6)
    a.glow(flame(21, 45, 36, 4), FOX, 2.6)
    return a


@motif('array')
def _() -> Art:
    a = Art()
    a.glow(ring(23, 23, 16, 4.5), (CURSE[1], CURSE[2]), 1)
    a.glow(star(23, 23, 9, 4, 4), (CURSE[2], WHITE), 2)
    for i in range(4):
        x, y = turned([(23, 9)], i * 90 + 45, (23, 23))[0]
        talisman(a, x, y, 11, 18, (-8, 10, -10, 8)[i], VIOLET[0] if i % 2 else CRIMSON)
    return a


@motif('yinyang')
def _() -> Art:
    a = Art()
    a.glow(disc(23, 23, 22.5), CURSE[:3], 1.6)
    ball = disc(23, 23, 17)
    a.fill(ball, WHITE)
    dark = (ball & (XX > 23) | disc(23, 31.5, 8.5)) & ~disc(23, 14.5, 8.5)
    a.fill(dark, INK)
    a.fill(disc(23, 14.5, 3), INK)
    a.fill(disc(23, 31.5, 3), WHITE)
    return a


@motif('purify')
def _() -> Art:
    a = Art()
    pink = ('#c65b9a', '#ffb3d9', '#fff0f8')
    a.glow(disc(23, 23, 21.5), (FROST[1], FROST[2], WHITE), 3)
    for turn, long in ((-74, 24), (74, 24), (-44, 28), (44, 28)):
        x, y = turned([(23, 38 - long / 2)], turn, (23, 38))[0]
        a.solid(blade(x, y, long, 9, turn), pink, 2)
    a.solid(blade(23, 23, 30, 11, 0), pink, 2)
    a.solid(disc(23, 38, 7, 3.4), JADE, 1)
    return a


# ---------- 葛叶兽：束缚与错开 ----------
def chain(a: Art, points: list[Point], size: float, ramp) -> None:
    """一节一节交替正侧面的锁链。"""
    gap = size * 1.25
    walked, last, index = gap, points[0], 0
    for p in points:
        walked += math.hypot(p[0] - last[0], p[1] - last[1])
        if walked >= gap:
            turn = math.degrees(math.atan2(p[1] - last[1], p[0] - last[0])) if p != last else 0
            if index % 2:
                a.solid(disc(p[0], p[1], size * 0.86, size * 0.3, turn), ramp, 1)
            else:
                a.solid(disc(p[0], p[1], size, size * 0.68, turn) & ~disc(p[0], p[1], size * 0.52, size * 0.26, turn), ramp, 1)
            walked, index = 0, index + 1
        last = p


@motif('bind')
def _() -> Art:
    a = Art()
    dark = ('#2c1b57', '#8a5be0', '#e2ceff')
    chain(a, curve((2, 6), (44, 40), steps=160), 6.2, dark)
    chain(a, curve((2, 40), (44, 6), steps=160), 6.2, dark)
    a.solid(disc(23, 23, 9.5), GOLD)
    a.fill(disc(23, 21.5, 3), INK)
    a.fill(poly([(21.5, 22), (24.5, 22), (26, 29), (20, 29)]), INK)
    return a


@motif('ambush')
def _() -> Art:
    a = Art()
    cloud = disc(23, 21, 21, 17) | disc(9, 29, 9) | disc(37, 29, 9) | disc(23, 34, 12, 9)
    a.solid(cloud, NIGHT, 3)
    for side in (-1, 1):
        a.glow(blade(23 + side * 9.5, 19, 16, 7, 90 + side * 26), (RED, YELLOW), 1.4)
        a.fill(rect(22 + side * 9.5, 15.5, 2.4, 7), INK)
    for i in range(5):
        x = 11.5 + i * 5
        a.fill(poly([(x, 30), (x + 5, 30), (x + 2.5, 36)]), WHITE)
    return a


@motif('snare')
def _() -> Art:
    a = Art()
    a.solid(stroke(curve((44, 2), (40, 14), (34, 22)), 4.6), WOOD, 1)
    a.solid(disc(21, 30, 20, 13) & ~disc(21, 30, 14.5, 8), WOOD, 1)
    talisman(a, 21, 23, 17, 31, -6, '#7be9f4', ('#1b1430', '#3a2a63', '#6d53ab'))
    front = disc(21, 30, 20, 13) & ~disc(21, 30, 14.5, 8) & (YY > 32)
    a.solid(front, WOOD, 1)
    return a


@motif('mist')
def _() -> Art:
    a = Art()
    for x, y, s, ramp in ((30, 13, 1, (VIOLET[1], VIOLET[2], WHITE)), (14, 21, 1.05, (VIOLET[1], VIOLET[2], WHITE)), (27, 33, 1.25, ('#a992d8', '#efe6ff', WHITE))):
        puff = disc(x, y, 8 * s) | disc(x - 9 * s, y + 3 * s, 6 * s) | disc(x + 9 * s, y + 3 * s, 6 * s) | rect(x - 13 * s, y + 3 * s, 26 * s, 6 * s)
        a.solid(puff, ramp, 2)
    return a


@motif('drain')
def _() -> Art:
    a = Art()
    # 魂火被吸进漩涡。
    a.solid(disc(18, 28, 17.5), NIGHT, 3)
    swirl = [(18 + math.cos(t * 0.16) * (2 + t * 0.2), 28 + math.sin(t * 0.16) * (2 + t * 0.2)) for t in range(66)]
    a.fill(stroke(swirl, taper(2.5, 4)), VIOLET[2])
    soul = stroke(curve((22, 24), (28, 26), (31, 14), (44, 3)), taper(3, 1)) | disc(34, 13, 8) | poly([(28, 9), (45, 0), (41, 15)])
    a.glow(soul, (FROST[1], FROST[2], WHITE), 1.6)
    a.fill(disc(31.5, 13, 1.6) | disc(36, 14, 1.6), INK)
    return a


@motif('mirage')
def _() -> Art:
    a = Art()
    ghost = ('#4b2a94', '#8a5be0', '#d9c2ff')
    solid = ('#0f7f8c', '#7be9f4', WHITE)
    # 同一枚菱形上下两半左右错开。
    a.solid(poly([(28, 1), (45, 22), (11, 22)]), ghost, 2)
    a.solid(poly([(0, 24), (34, 24), (17, 45)]), solid, 2)
    a.glow(poly([(34, 34), (46, 34), (40, 41)]) | rect(37.6, 27, 4.8, 9), (WHITE,))
    a.glow(poly([(0, 12), (12, 12), (6, 5)]) | rect(3.6, 10, 4.8, 9), (WHITE,))
    return a


# ---------- 敌人牌 ----------
@motif('club')
def _() -> Art:
    a = Art()
    burst(a, 12, 33, 15, count=9)
    a.solid(stroke(curve((14, 28), (44, 2)), taper(19, 6)), WOOD, 3)
    for x, y in ((14, 21), (22, 26), (23, 16)):
        a.solid(disc(x, y, 2.6), STEEL, 1)
    return a


@motif('vanish')
def _() -> Art:
    a = Art()
    body = disc(23, 19, 15.5, 17) | poly([(7.5, 19), (38.5, 19), (41, 41), (35, 37), (29, 44), (23, 38), (17, 44), (11, 37), (5, 41)])
    a.solid(body, ('#9a92b8', '#e6e2f2', WHITE), 2)
    for side in (-1, 1):
        a.fill(disc(23 + side * 6, 18, 3.4, 4.6), INK)
    a.fill(disc(23, 28, 4.4, 3), CRIMSON)
    # 下半身已经淡成一片点阵。
    a.erase((YY > 27) & ((XX.astype(int) + YY.astype(int)) % 2 == 0))
    a.erase((YY > 35) & (XX.astype(int) % 2 == 0))
    return a


@motif('scale')
def _() -> Art:
    a = Art()
    shape = kite(23, 23, 40, 44)
    a.solid(shape, ('#2b1d5c', '#4f3aa0', '#8a74dd'), 2)
    inner = shrink(shape, 3)
    for row in range(5, -1, -1):
        for col in range(5):
            x, y = 3 + col * 10 + (5 if row % 2 else 0), 3 + row * 8
            scale = disc(x, y, 5.6, 7.4) & (YY > y - 2) & inner
            if scale.any():
                a.fill(scale, '#2b1d5c')
                a.fill(shrink(disc(x, y, 5.6, 7.4) & (YY > y - 3), 1) & inner, '#7a62d2')
                a.fill(disc(x - 1.5, y + 1.5, 1.8, 2.6) & inner, '#b9a8f5')
    return a


@motif('nibble')
def _() -> Art:
    a = Art()
    dark = ('#6e6a92', '#a9a5cf', '#dedbf5')
    a.fill(disc(22, 24, 17, 12), CRIMSON)
    a.solid(poly([(1, 21), (4, 7), (22, 1), (40, 7), (44, 21), (34, 15), (22, 13), (10, 15)]), dark, 2)
    a.solid(poly([(1, 26), (4, 40), (22, 45), (40, 40), (44, 26), (34, 32), (22, 34), (10, 32)]), dark, 2)
    for i, x in enumerate((8, 17, 27, 36)):
        a.solid(poly([(x - 5, 13 if i in (1, 2) else 15), (x + 5, 13 if i in (1, 2) else 15), (x, 24)]), PAPER, 1)
    for x in (12.5, 22, 31.5):
        a.solid(poly([(x - 4.6, 34), (x + 4.6, 34), (x, 24)]), PAPER, 1)
    return a


@motif('bastion')
def _() -> Art:
    a = Art()
    a.solid(kite(23, 23, 38, 44), ('#3d4256', '#7c849e', '#cfd6e8'), 2)
    inner = kite(23, 22.5, 28, 33)
    a.solid(inner, PAPER, 2)
    # 盾面上的红鹰。
    a.fill(inner & (blade(15, 20, 19, 7, -38) | blade(31, 20, 19, 7, 38) | blade(23, 24, 22, 7, 0) | disc(23, 13, 3.4)), RED)
    return a


@motif('windup')
def _() -> Art:
    a = Art()
    gear = disc(17, 29, 13)
    for i in range(8):
        x, y = turned([(17, 14.5)], i * 45, (17, 29))[0]
        gear |= rect(x - 3, y - 3, 6, 6, i * 45)
    a.solid(gear, STEEL, 2)
    a.solid(disc(17, 29, 5), ('#22222e', '#4a4a5e', '#8d8da6'), 1)
    a.solid(line((17, 29), (32, 14), 5.4), GOLD, 1)
    for x, y in ((29, 6), (40, 17)):
        a.solid(disc(x, y, 7) & ~disc(x, y, 3), GOLD, 1)
    return a


@motif('web')
def _() -> Art:
    a = Art()
    centre = (24, 21)
    web = np.zeros((SIZE, SIZE), bool)
    for i in range(8):
        x, y = turned([(24, 21 - 27)], i * 45 + 12, centre)[0]
        web |= line(centre, (x, y), 2)
    for r in (8, 15, 22):
        corners = [turned([(24, 21 - r)], i * 45 + 12, centre)[0] for i in range(9)]
        for p, q in zip(corners, corners[1:]):
            mid = ((p[0] + q[0]) / 2 * 0.86 + 24 * 0.14, (p[1] + q[1]) / 2 * 0.86 + 21 * 0.14)
            web |= stroke(curve(p, mid, q, steps=20), 1.9)
    a.fill(web, WHITE)
    for x, y, r in ((12, 34, 7.5), (32, 38, 5)):
        a.solid(disc(x, y, r) | poly([(x - r * 0.72, y - r * 0.6), (x + r * 0.72, y - r * 0.6), (x, y - r * 1.9)]), ('#5a2a94', '#a45be0', '#ecd0ff'), 2)
    return a


@motif('spore')
def _() -> Art:
    a = Art()
    a.solid(poly([(16, 26), (31, 26), (34, 43), (13, 43)]), ('#a98f6a', '#ecd9b4', '#fff6e0'), 2)
    cap = disc(23.5, 21, 21, 17) & (YY < 27)
    a.solid(cap, ('#4c3a86', '#8a6fc4', '#bba6ea'), 3)
    for x, y, r in ((12, 18, 3.6), (24, 11, 4.4), (35, 19, 3.4)):
        a.solid(disc(x, y, r), GOLD, 1)
    for x in (19, 28):
        a.fill(disc(x, 33, 1.7, 2.6), INK)
    for x, y, r in ((5, 35, 3.4), (42, 33, 2.8), (40, 43, 2.4)):
        a.solid(disc(x, y, r), ('#5a2a94', '#a45be0', '#ecd0ff'), 1)
    return a


@motif('chime')
def _() -> Art:
    a = Art()
    for x in (9, 38):
        a.solid(disc(x, 8, 6.5), GOLD, 2)
    a.solid(disc(23.5, 26, 20), GOLD, 3)
    a.solid(disc(23.5, 26, 14.5), PAPER, 1)
    for i in range(12):
        x, y = turned([(23.5, 14.5)], i * 30, (23.5, 26))[0]
        a.fill(disc(x, y, 1.7 if i % 3 == 0 else 1), INK)
    a.fill(line((23.5, 26), (23.5, 17), 2.6), INK)
    a.fill(line((23.5, 26), (31, 29), 2.6), CRIMSON)
    return a


@motif('boulder')
def _() -> Art:
    a = Art()
    # 滚过来的路上扬起的土。
    for x, y, r in ((41, 30, 4), (37, 40, 5), (44, 38, 2.6)):
        a.solid(disc(x, y, r), ('#8b6f4f', '#c9ab7f', '#f0dcb4'), 1)
    rock = poly([(7, 18), (16, 7), (29, 6), (38, 16), (39, 29), (30, 40), (15, 41), (5, 31)])
    a.solid(rock, ('#4d5468', '#8b93a8', '#cfd6e4'), 3)
    for p, q in (((15, 12), (20, 21)), ((20, 21), (13, 28)), ((20, 21), (31, 25)), ((31, 25), (29, 35))):
        a.fill(line(p, q, 1.8) & rock, '#3a4052')
    a.fill(disc(13, 19, 2.4) | disc(25, 13, 2), '#eef3fb')
    return a


@motif('zap')
def _() -> Art:
    a = Art()
    a.glow(disc(17, 30, 13), ('#1d5fb0', '#5fb0f2', '#d6f0ff'), 3)
    a.solid(poly([(38, 3), (19, 22), (27, 24), (9, 43), (34, 23), (25, 20)]), GOLD, 1)
    for x, y, r in ((7, 15, 5), (37, 36, 5.5), (29, 42, 3.4)):
        a.solid(spark(x, y, r), GOLD, 1)
    return a


@motif('icearrow')
def _() -> Art:
    a = Art()
    a.solid(line((38, 7), (15, 31), 5), ('#2a78c8', '#7cc6f7', '#ffffff'), 1)
    a.solid(poly([(3, 43), (8, 22), (15, 30), (24, 38)]), ('#2a78c8', '#a9def9', '#ffffff'), 2)
    for x, y in ((34, 5), (41, 12)):
        a.solid(blade(x, y, 15, 5, 45), ('#1d5fb0', '#5fb0f2', '#d6f0ff'), 1)
    for x, y, r in ((9, 9, 5), (36, 35, 6), (22, 12, 3)):
        a.solid(star(x, y, r, r * 0.4, 6), ('#5fb0f2', '#d6f0ff', '#ffffff'), 1)
    return a


@motif('lullaby')
def _() -> Art:
    a = Art()
    # 两个连着的音符。
    beam = poly([(14, 8), (38, 3), (38, 10), (14, 15)])
    stems = rect(14, 9, 4, 25) | rect(34, 5, 4, 24)
    heads = disc(11, 35, 8, 6, -18) | disc(31, 30, 8, 6, -18)
    a.solid(beam | stems | heads, ('#13754f', '#3cc487', '#c8f7dc'), 2)
    for x, y, r in ((5, 15, 4), (42, 40, 4.4), (22, 42, 3)):
        a.solid(spark(x, y, r), GOLD, 1)
    return a


@motif('leap')
def _() -> Art:
    a = Art()
    # 跃过去留下的弧线，落点是一只马蹄铁。
    for r, w in ((34, 5), (26, 3.6)):
        a.solid(arc(40, 40, r, swell(w, 0.6), 186, 268), GOLD, 1)
    shoe = (disc(16, 30, 13, 14) & ~disc(16, 31, 6.4, 8.4)) & ~rect(10.5, 34, 11, 12)
    a.solid(shoe, STEEL, 2)
    for x, y in ((6.6, 27), (9.6, 21), (22.4, 21), (25.4, 27)):
        a.fill(disc(x, y, 1.4), INK)
    return a


@motif('prayer')
def _() -> Art:
    a = Art()
    a.glow(disc(23, 17, 16), HOLY, 3)
    # 光里的十字权杖。
    a.solid(rect(20.5, 6, 5, 38), GOLD, 1)
    a.solid(rect(12, 14, 22, 5), GOLD, 1)
    a.solid(disc(23, 16.5, 5), ('#4b2a94', '#8a5be0', '#d9c2ff'), 1)
    for x, y, r in ((7, 33, 4.6), (38, 35, 5.2), (40, 5, 3.4)):
        a.solid(spark(x, y, r), HOLY[1:4], 1)
    return a


@motif('glare')
def _() -> Art:
    a = Art()
    eye = disc(23, 36, 26, 25) & disc(23, 10, 26, 25)
    a.solid(eye, ('#2a1430', '#5b2247', '#8d3450'), 2)
    a.solid(disc(23, 23, 10.5), (CRIMSON, RED, ORANGE), 3)
    a.fill(disc(23, 23, 2.6, 9), INK)
    a.fill(disc(19, 18, 2.2), WHITE)
    for x, y, tip in ((9, 11, (2, 3)), (23, 7, (23, -1)), (37, 11, (44, 3))):
        a.solid(poly([(x - 4, y + 1), (x + 4, y + 1), tip]), (CRIMSON, RED, ORANGE), 1)
    return a


@motif('deathclaw')
def _() -> Art:
    a = Art()
    for lane in (-1, 0, 1):
        x, y = 23 + lane * 11, 23 + lane * 3
        side = stroke(curve((x + 14, y - 22), (x + 6, y + 4), (x - 14, y + 20)), swell(11 if lane == 0 else 9.5))
        a.glow(side, (CRIMSON, HELL[0], INK), 1)
        a.fill(stroke(curve((x + 13, y - 20), (x + 5, y + 3), (x - 12, y + 18)), swell(3)), '#ff6a5a')
    return a


@motif('overlord')
def _() -> Art:
    a = Art()
    burst(a, 21, 25, 23, (CRIMSON, RED, ORANGE), count=12)
    fist(a, 24, 23, 15, ('#1f6b2e', '#57c84d', '#c9f59a'))
    return a


# ---------- 小妖兽与噬能：等画好的图替换 ----------
@motif('prank')
def _() -> Art:
    """咧嘴笑的小炸弹。"""
    a = Art()
    a.solid(rect(27, 6, 9, 8, 35), GUN, 1)
    a.fill(stroke(curve((33, 8), (38, 0), (42, 9)), 2.4), PAPER[0])
    burst(a, 41, 10, 5, (ORANGE, YELLOW), 6)
    a.solid(disc(20, 27, 17.5), DUSK, 3)
    a.fill(disc(12, 18, 3.4, 2.2, -40), '#ead2ff')
    for x in (13, 25):
        a.fill(poly([(x - 4, 21), (x + 4, 23 if x < 20 else 20), (x, 28)]), YELLOW)
    grin = poly([(8, 31), (32, 31), (27, 39), (20, 41), (12, 38)])
    a.fill(grin, INK)
    for x in (10, 15, 20, 25):
        a.fill(poly([(x, 31), (x + 5, 31), (x + 2.5, 36)]), WHITE)
    return a


@motif('night')
def _() -> Art:
    a = Art()
    a.glow(flame(23, 43, 41, 4), VENOM[:4], 3)
    a.fill(flame(22, 41, 14, 1), VENOM[4])
    return a


@motif('trick')
def _() -> Art:
    """倒过来的礼帽，里面冒着噬能。"""
    a = Art()
    a.glow(flame(22, 21, 18, -3) | flame(31, 21, 14, 4), VENOM[2:], 2)
    a.solid(poly(turned([(10, 21), (35, 21), (32, 43), (13, 43)], 10, (23, 24))), DUSK, 3)
    a.solid(disc(24, 21, 20, 5.5, 10), DUSK, 2)
    a.fill(disc(24, 20.5, 13, 3, 10), VENOM[2])
    a.fill(poly(turned([(10.8, 25), (34.4, 25), (33.7, 30), (11.4, 30)], 10, (23, 24))), CRIMSON)
    return a


@motif('finale')
def _() -> Art:
    """往里收紧的黑球。"""
    a = Art()
    for i in range(3):
        a.solid(arc(23, 23, 19, swell(7), i * 120 + 10, i * 120 + 95), (VENOM[1], VENOM[2], VENOM[3]), 1)
    a.solid(disc(23, 23, 12), (INK, '#30164a', '#7d45ad'), 3)
    a.fill(spark(23, 23, 7), VENOM[4])
    return a


@motif('reap')
def _() -> Art:
    a = Art()
    a.solid(line((37, 11), (13, 44), 4.6), WOOD, 1)
    edge = curve((40, 13), (24, -5), (3, 19), steps=40) + curve((3, 19), (22, 7), (36, 19), steps=40)
    a.solid(poly(edge), STEEL, 2)
    a.solid(disc(36, 13, 4.4), GOLD, 1)
    a.solid(disc(36, 13, 1.8), VENOM[1:4], 1, False)
    return a


@motif('veil')
def _() -> Art:
    """嵌着星纹的六角水晶盾。"""
    a = Art()
    hexagon = [(23 + math.cos(math.radians(i * 60 + 38)) * 21, 23 + math.sin(math.radians(i * 60 + 38)) * 21) for i in range(6)]
    a.solid(poly(hexagon), GOLD, 2)
    inner = poly([(23 + (x - 23) * 0.8, 23 + (y - 23) * 0.8) for x, y in hexagon])
    a.solid(inner, VIOLET, 3)
    a.solid(star(23, 23, 11, 4.6, 5, 8), VENOM[2:5], 1)
    return a


@motif('feast')
def _() -> Art:
    """咬过一口的带骨肉。"""
    a = Art()
    a.solid(line((28, 18), (41, 5), 5), PAPER, 1)
    a.solid(disc(39, 4.5, 4) | disc(42, 9, 4), PAPER, 1)
    meat = disc(18, 27, 17, 14, -40)
    bite = disc(4, 24, 7) | disc(8, 34, 6.4) | disc(4, 40, 6)
    a.solid(meat & ~bite, (VENOM[0], VENOM[1], VENOM[2]), 3)
    a.fill(shrink(meat, 2) & (disc(5, 25, 9.5) | disc(9, 35, 9)) & ~bite, VENOM[4])
    a.fill(disc(20, 18, 5, 2, -40), VENOM[3])
    return a


@motif('banquet')
def _() -> Art:
    """张开的一副獠牙。"""
    a = Art()
    jaw = disc(23, 23, 21, 19)
    a.solid(jaw, (VENOM[0], VENOM[1], VENOM[2]), 3)
    mouth = disc(23, 23, 16, 13)
    a.fill(mouth, INK)
    a.fill(mouth & disc(23, 35, 11, 7), VENOM[2])
    for x, size in ((10, 7), (17, 10), (29, 10), (36, 7)):
        a.fill(poly([(x - 4, 11), (x + 4, 11), (x, 13 + size)]) & jaw, WHITE)
        a.fill(poly([(x - 3.4, 36), (x + 3.4, 36), (x, 35 - size * 0.8)]) & jaw, PAPER[0])
    return a


BLOOD = ('#5c0a1e', '#a3172e', '#d92b3c', '#ff7a78')
BAT = ('#1d1236', '#43296f', '#7a53b5')
BONE = ('#8f7f74', '#d8cbb4', '#fffdf2')


def drop(a: Art, x: float, y: float, r: float) -> None:
    """一滴血，左上有一点高光。"""
    a.solid(poly([(x, y - r * 2.4), (x - r * 0.95, y - r * 0.2), (x + r * 0.95, y - r * 0.2)]) | disc(x, y, r), BLOOD[1:4], 1)
    a.fill(disc(x - r * 0.35, y - r * 0.1, r * 0.3), WHITE)


@motif('fang')
def _() -> Art:
    """上颚一对长牙，牙尖挂着血。"""
    a = Art()
    a.solid(poly(curve((3, 20), (5, 3), (23, 3)) + curve((23, 3), (41, 3), (43, 20)) + curve((43, 20), (23, 11), (3, 20))), BLOOD[:3], 3)
    for x, lean in ((11, 1), (35, -1)):
        a.solid(poly(curve((x - 6, 13), (x - 5, 28), (x + lean * 3, 39)) + curve((x + lean * 3, 39), (x + 6, 27), (x + 6, 13))), BONE, 2)
    for x in (19, 27):
        a.solid(poly([(x - 3.6, 12), (x + 3.6, 12), (x, 21)]), BONE, 1)
    drop(a, 14, 42, 2.6)
    return a


@motif('bloodrite')
def _() -> Art:
    """盛满血的金杯。"""
    a = Art()
    a.solid(rect(19.5, 28, 7, 11), GOLD, 1)
    a.solid(disc(23, 41, 12, 3.6), GOLD, 1)
    a.solid(poly(curve((5, 15), (6, 33), (23, 33)) + curve((23, 33), (40, 33), (41, 15))), GOLD, 3)
    a.solid(disc(23, 15, 18, 5.4), GOLD, 1)
    a.solid(disc(23, 15.4, 15, 3.6), BLOOD[1:4], 1, False)
    a.solid(disc(23, 24, 3.6), BLOOD[1:4], 1)
    drop(a, 23, 8, 3.2)
    return a


@motif('torrent')
def _() -> Art:
    """翻卷起来的血浪，浪头朝左下扑。"""
    a = Art()
    a.solid(poly(curve((44, 43), (46, 4), (22, 4)) + curve((22, 4), (3, 4), (3, 24)) + curve((3, 24), (8, 14), (19, 16)) + curve((19, 16), (27, 19), (21, 43))), BLOOD[:3], 4)
    a.solid(stroke(curve((8, 15), (17, 11), (24, 17)) + curve((24, 17), (29, 23), (21, 27)), taper(4, 2.4)), BLOOD[1:4], 1)
    a.fill(stroke(curve((7, 14), (14, 6), (26, 9)), swell(2.4)), WHITE)
    for bend in ((38, 20), (33, 24)):
        a.fill(stroke(curve((bend[0] - 6, 13), bend, (bend[0] - 3, 41)), swell(2.2)), BLOOD[3])
    drop(a, 6, 34, 2.6)
    drop(a, 13, 42, 2)
    return a


@motif('nightraid')
def _() -> Art:
    """张着翅膀的蝙蝠，红眼睛。"""
    a = Art()
    for side in (-1, 1):
        x = lambda v: 23 + side * v  # noqa: E731
        wing = curve((x(3), 19), (x(11), 11), (x(20), 6)) + curve((x(20), 6), (x(24), 18), (x(20), 31)) + curve((x(20), 31), (x(17), 24), (x(13), 30)) + curve((x(13), 30), (x(10), 25), (x(5), 33))
        a.solid(poly(wing), BAT, 2)
        for end in ((20, 30), (12, 29)):
            a.fill(line((x(18), 9), (x(end[0]), end[1]), 1.2), BAT[2])
    a.solid(disc(23, 27, 6, 10), BAT, 2)
    a.solid(poly([(16, 17), (16, 7), (22, 13)]) | poly([(30, 17), (30, 7), (24, 13)]) | disc(23, 18, 7.4, 6.4), BAT, 2)
    a.fill(disc(20, 18, 1.7) | disc(26, 18, 1.7), BLOOD[3])
    a.fill(poly([(20, 22), (22.6, 22), (21.3, 26)]) | poly([(23.6, 22), (26, 22), (24.8, 26)]), WHITE)
    return a


@motif('clot')
def _() -> Art:
    """血凝成的盾，还在往下滴。"""
    a = Art()
    shape = lambda k: [(23 + (x - 23) * k, 21 + (y - 21) * k) for x, y in curve((23, 2), (32, 7), (42, 5)) + curve((42, 5), (43, 28), (23, 40)) + curve((23, 40), (3, 28), (4, 5)) + curve((4, 5), (14, 7), (23, 2))]  # noqa: E731
    a.solid(poly(shape(1)), BLOOD[:3], 2)
    a.solid(poly(shape(0.72)), BLOOD[1:4], 3)
    a.fill(poly([(23, 10), (16, 23), (30, 23)]) | disc(23, 24, 7), BLOOD[0])
    a.fill(disc(20.4, 23, 2), WHITE)
    drop(a, 12, 42, 2.2)
    drop(a, 33, 43, 1.8)
    return a


@motif('deathscream')
def _() -> Art:
    """张嘴尖叫的骷髅，两边是声波。"""
    a = Art()
    for side in (-1, 1):
        for r, color in ((17, BLOOD[2]), (22, BLOOD[1])):
            a.solid(arc(23, 24, r, swell(4), -32 if side > 0 else 148, 32 if side > 0 else 212), (BLOOD[0], color, BLOOD[3]), 1)
    a.solid(disc(23, 17, 13.5, 13) | rect(14.5, 24, 17, 17), BONE, 3)
    a.fill(disc(17.5, 18, 3.8, 4.4) | disc(28.5, 18, 3.8, 4.4), INK)
    a.fill(disc(17.5, 19, 1.5) | disc(28.5, 19, 1.5), BLOOD[2])
    a.fill(poly([(23, 22), (20.6, 26), (25.4, 26)]), BONE[0])
    a.fill(disc(23, 34, 5, 6), INK)
    a.fill(disc(23, 37, 3, 2.4), BLOOD[1])
    return a
