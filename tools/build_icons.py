#!/usr/bin/env python3
"""用基尔兽的头像拼出桌面图标与网页图标。改动后重跑：

    /opt/homebrew/opt/python@3.11/bin/python3.11 tools/build_icons.py
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'assets/vendor/digimon-ds/original'
YELLOW = (255, 208, 51, 255)
LIGHT = (255, 229, 138, 255)
# 头（含两只角）在原图里的左缘与宽度。
FACE = (11, 26)


def icon(size: int, scale: int, top: int, body: bool = False) -> Image.Image:
    """黄底放射光，头像按整数倍放大后居中；top 为头顶离上沿几个画面像素。

    只露出头时去掉左边的尾巴尖，免得边上多出一小块；缩得小、露出身体时整只都画。
    """
    cells = math.ceil(size / scale)
    middle = cells / 2
    ground = Image.new('RGBA', (cells, cells), YELLOW)
    for y in range(cells):
        for x in range(cells):
            angle = math.atan2(y + 0.5 - middle * 1.2, x + 0.5 - middle)
            if int((angle + math.pi) / (math.pi / 8) + 0.5) % 2:
                ground.putpixel((x, y), LIGHT)
    face = Image.open(next(SOURCE.glob('*/Guilmon.gif'))).convert('RGBA')
    face = face.crop(face.getbbox())
    left, width = FACE
    skip = 0 if body else left - 2
    x = (cells - width) // 2 - left + skip
    face = face.crop((skip, 0, min(face.width, skip + cells - max(0, x)), cells - top))
    if x < 0:
        face, x = face.crop((-x, 0, face.width, face.height)), 0
    ground.alpha_composite(face, (x, top))
    big = ground.resize((cells * scale, cells * scale), Image.NEAREST)
    edge = (big.width - size) // 2
    return big.crop((edge, edge, edge + size, edge + size)).convert('RGB')


def main() -> None:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'public/icons'
    out.mkdir(parents=True, exist_ok=True)
    for name, size, scale, top, body in [
        ('pwa-512', 512, 14, 3, False),
        ('pwa-192', 192, 5, 4, False),
        ('apple-touch-icon', 180, 5, 3, False),
        # 安卓会把它裁成圆形等形状，头像缩进中间的安全范围。
        ('maskable-512', 512, 10, 9, True),
        ('favicon', 64, 2, 0, False),
    ]:
        icon(size, scale, top, body).save(out / f'{name}.png', optimize=True)


if __name__ == '__main__':
    main()
