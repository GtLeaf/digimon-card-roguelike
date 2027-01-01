#!/usr/bin/env python3
"""画八枚徽章：金边圆章，珐琅底，中间是纹章。改动后重跑：

    /opt/homebrew/opt/python@3.11/bin/python3.11 tools/build_badges.py

每枚 36×36，横排成一张，顺序与 src/game/badges.ts 里的 BADGES 相同，输出 public/badges.png。
纹章用几何形状写出来再落到像素格上，改形状只改 crest()；明暗按左上光算，只用几个色阶，没有渐变。
"""
from __future__ import annotations

from math import cos, pi, sin
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SIZE = 36
# 一个像素里取 8×8 个点，过半在形状里就算有。
FINE = 8


def rgb(text: str) -> tuple[int, int, int]:
    return tuple(int(text[i : i + 2], 16) for i in (1, 3, 5))  # type: ignore[return-value]


# 每枚五个色阶，由暗到亮。底色用最暗的两个，纹章用最亮的三个。
COLORS = {
    'courage': ('#7c2a0c', '#c9501a', '#ff8a3c', '#ffb867', '#ffe9c2'),
    'friendship': ('#16356e', '#2b62b8', '#5aa9ff', '#9accff', '#e6f4ff'),
    'love': ('#701528', '#b82b3c', '#ff6b6b', '#ff9f98', '#ffe3df'),
    'knowledge': ('#3c1f74', '#6b40b8', '#b98cff', '#d5b9ff', '#f4eaff'),
    'purity': ('#14532f', '#2b8f4c', '#62d67a', '#a0f0a8', '#ecffe9'),
    'honesty': ('#3e4760', '#737f98', '#b9c4d4', '#dfe6f0', '#ffffff'),
    'hope': ('#7a4a06', '#c78a12', '#ffd033', '#ffe57e', '#fffbe0'),
    'light': ('#80286a', '#c44fa0', '#ff9fe0', '#ffc8ee', '#fff0fb'),
}
GOLD = [rgb(c) for c in ('#4f3510', '#8f6420', '#d09a35', '#f3cf6a', '#fff4c4')]
INK = rgb('#171321')


# ---------- 形状：坐标从 -1 到 1，y 向下，返回每个点在不在里面 ----------
def circle(x, y, cx, cy, r):
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def ring(x, y, cx, cy, r, width):
    d = np.hypot(x - cx, y - cy)
    return (d <= r) & (d >= r - width)


def polygon(x, y, points):
    inside = np.zeros_like(x, bool)
    for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]):
        if y1 != y2:
            inside ^= ((y1 > y) != (y2 > y)) & (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1)
    return inside


def diamond(x, y, cx, cy, r):
    return abs(x - cx) + abs(y - cy) < r


def spike(x, y, angle, start, end, width, bend=0.0):
    """从中心往外的一根尖刺，bend 让尖端拐一点。"""

    def at(r, t):
        return r * cos(angle) - t * sin(angle), r * sin(angle) + t * cos(angle)

    middle = (start + end) / 2
    return polygon(
        x,
        y,
        [
            at(start, -width),
            at(middle, -width * 0.62 + bend * 0.45),
            at(end, bend),
            at(middle, width * 0.62 + bend * 0.45),
            at(start, width),
        ],
    )


def drop(x, y, cx, cy, r, top):
    return circle(x, y, cx, cy, r) | polygon(
        x,
        y,
        [
            (cx, top),
            (cx + r * 0.5, cy - r * 0.95),
            (cx + r * 0.93, cy - r * 0.36),
            (cx - r * 0.93, cy - r * 0.36),
            (cx - r * 0.5, cy - r * 0.95),
        ],
    )


def heart(x, y, size, oy):
    x, y = x / size, (y - oy) / size
    sides = [(-0.9, -0.05), (0, -0.45), (0.9, -0.05), (0.45, 0.5), (0, 0.95), (-0.45, 0.5)]
    return circle(x, y, -0.47, -0.3, 0.5) | circle(x, y, 0.47, -0.3, 0.5) | polygon(x, y, sides)


def crest(name, x, y):
    """一枚纹章：整个形状，和嵌在正中、颜色深一些的一块。"""
    if name == 'courage':
        shape = circle(x, y, 0, 0, 0.44)
        for i in range(8):
            shape |= spike(x, y, i * pi / 4 - pi / 2, 0.52, 0.84 if i % 2 else 0.98, 0.19, 0.1)
        return shape & ~ring(x, y, 0, 0, 0.55, 0.1), circle(x, y, 0, 0, 0.24)
    if name == 'friendship':
        core = circle(x, y, 0, 0, 0.17)
        shape = ring(x, y, 0, 0, 0.47, 0.17) | core
        for i in range(4):
            shape |= spike(x, y, i * pi / 2 + pi / 4, 0.4, 1.16, 0.25, 0.16)
        return shape, core
    if name == 'love':
        return heart(x, y, 0.96, 0.02), heart(x, y, 0.44, -0.02)
    if name == 'knowledge':
        cores = circle(x, y, -0.5, 0, 0.14) | circle(x, y, 0.5, 0, 0.14)
        shape = ring(x, y, -0.5, 0, 0.47, 0.17) | ring(x, y, 0.5, 0, 0.47, 0.17) | cores
        shape |= (abs(x) < 0.16) & (abs(y) < 0.1)
        for way in (-1, 1):
            shape |= spike(x, y, way * pi / 2, 0.3, 0.92, 0.15)
        return shape, cores
    if name == 'purity':
        return drop(x, y, 0, 0.34, 0.62, -1.0), drop(x, y, 0, 0.46, 0.3, -0.22)
    if name == 'honesty':
        shape = (abs(x) < 0.13) & (abs(y) < 0.74) | (abs(y + 0.06) < 0.13) & (abs(x) < 0.74)
        for cx, cy in ((0, -0.7), (-0.7, -0.06), (0.7, -0.06)):
            shape |= circle(x, y, cx, cy, 0.27)
        shape |= drop(x, y, 0, 0.68, 0.28, 0.1) | diamond(x, y, 0, -0.06, 0.36)
        return shape, diamond(x, y, 0, -0.06, 0.18)
    if name == 'hope':
        shape = circle(x, y, 0, 0, 0.4)
        for i in range(8):
            end, width = (0.8, 0.17) if i % 2 else (1.02, 0.24)
            shape |= spike(x, y, i * pi / 4 - pi / 2, 0.3, end, width)
        return shape, diamond(x, y, 0, 0, 0.28)
    # 光明：四片长瓣围着中心，斜角上各有一点。
    core = diamond(x, y, 0, 0, 0.24)
    shape = core.copy()
    for i in range(4):
        angle = i * pi / 2
        along, across = x * cos(angle) + y * sin(angle), y * cos(angle) - x * sin(angle)
        bulge = np.sin(np.clip((along - 0.32) / 0.72, 0, 1) * pi) ** 0.7
        shape |= (along > 0.32) & (along < 1.04) & (abs(across) < 0.25 * bulge)
        angle += pi / 4
        shape |= diamond(x, y, 0.55 * cos(angle), 0.55 * sin(angle), 0.19)
    return shape, core


# ---------- 落到像素格上 ----------
def raster(draw, unit):
    """unit 是形状里的一个单位占几格。整枚往上提半格，给底下的影子留一行。"""
    spots = (np.arange(SIZE * FINE) + 0.5) / FINE
    x, y = np.meshgrid((spots - SIZE / 2) / unit, (spots - SIZE / 2 + 0.5) / unit)
    shapes = draw(x, y)
    return [
        part.reshape(SIZE, FINE, SIZE, FINE).mean((1, 3)) >= 0.5
        for part in (shapes if isinstance(shapes, tuple) else (shapes,))
    ]


def shift(mask, dx, dy):
    moved = np.zeros_like(mask)
    moved[max(dy, 0) : SIZE + min(dy, 0), max(dx, 0) : SIZE + min(dx, 0)] = mask[
        max(-dy, 0) : SIZE + min(-dy, 0), max(-dx, 0) : SIZE + min(-dx, 0)
    ]
    return moved


def grow(mask):
    return mask | shift(mask, 1, 0) | shift(mask, -1, 0) | shift(mask, 0, 1) | shift(mask, 0, -1)


def mix(a, b):
    return tuple((np.array(a) + np.array(b)) // 2)


def badge(name: str) -> Image.Image:
    tones = [rgb(c) for c in COLORS[name]]
    radius = SIZE / 2 - 1.6
    (disc,) = raster(lambda x, y: circle(x, y, 0, 0, 1), radius)
    (field,) = raster(lambda x, y: circle(x, y, 0, 0, 1), radius - 3)
    rim = disc & ~field
    outline = grow(disc)
    solid = outline | shift(outline, 0, 1)
    ys, xs = np.mgrid[0:SIZE, 0:SIZE]
    slope = xs + ys - SIZE

    image = np.zeros((SIZE, SIZE, 3), int)
    image[solid] = INK
    # 金边：左上受光，右下背光。
    lit = rim & (~shift(rim, 1, 0) | ~shift(rim, 0, 1))
    dark = rim & (~shift(rim, -1, 0) | ~shift(rim, 0, -1))
    image[rim] = GOLD[2]
    image[rim & (slope > SIZE * 0.16)] = mix(GOLD[1], GOLD[2])
    image[lit & ~dark] = GOLD[3]
    image[lit & ~dark & (slope < -SIZE * 0.1)] = GOLD[4]
    image[dark] = GOLD[1]
    # 珐琅底：右下半暗一些，金边在左上投下一圈影子。
    image[field] = tones[1]
    image[field & (slope > SIZE * 0.06)] = mix(tones[0], tones[1])
    image[field & (~shift(field, 1, 0) | ~shift(field, 0, 1))] = tones[0]
    # 纹章：比底色浅，右下有影子；很细的地方不再压暗边，免得看不清。
    shape, core = raster(lambda x, y: crest(name, x, y), SIZE * 0.3)
    image[grow(shape) & field & shift(shape, 1, 1) & ~shape] = tones[0]
    image[shape] = tones[4]
    edge = ~shift(shape, -1, 0) | ~shift(shape, 0, -1)
    image[shape & edge & shift(shape, 1, 0) & shift(shape, 0, 1)] = tones[3]
    image[core & shape] = tones[2]
    return Image.fromarray(np.dstack([image, solid * 255]).astype('uint8'), 'RGBA')


def main() -> None:
    sheet = Image.new('RGBA', (SIZE * len(COLORS), SIZE))
    for i, name in enumerate(COLORS):
        sheet.paste(badge(name), (i * SIZE, 0))
    target = ROOT / 'public/badges.png'
    sheet.save(target, optimize=True)
    print(f'{target.relative_to(ROOT)}: {sheet.size}, {target.stat().st_size} bytes')


if __name__ == '__main__':
    main()
