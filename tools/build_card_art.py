#!/usr/bin/env python3
"""把卡面要用的画合成一张图集：招式图案、出招的数码兽、头像。

卡面分两层，由界面叠起来：左下是这张牌的招式（card_motifs.py 逐张画出），
右上是出招的数码兽——自己的牌画搭档现在的形态，敌人牌画掉落它的敌人。
改动图案或裁切位置后重跑：

    /opt/homebrew/opt/python@3.11/bin/python3.11 tools/build_card_art.py

输出 public/cards.webp 与 src/game/card-art.json（各部分的位置）。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from card_motifs import MOTIFS, SIZE
from PIL import Image
from sprite_recolor import RECOLORS, recolor

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'assets/vendor/digimon-ds/original'
WIDTH = 736
FIGURE = (48, 64)
HEAD = 32

# 形态 -> (精灵, 立绘从哪里裁起, 头像的横纵偏移)。
# 立绘取 48×64，以精灵左上角为原点，让脸落在右上角、不被招式挡住；首领没有牌，不需要立绘。
# 头像默认取精灵正中、头顶贴着上沿，正数让画面往右、往下挪。
FORMS: dict[str, tuple[str, tuple[int, int] | None, tuple[int, int]]] = {
    'guilmon': ('Guilmon', (-9, 9), (4, -8)),
    'growlmon': ('Growlmon', (3, 11), (2, -6)),
    'wargrowlmon': ('WarGrowlmon', (5, 20), (12, -20)),
    'blackwargrowlmon': ('BlackWarGrowlmon', (6, 20), (14, -20)),
    'dukemon': ('Dukemon', (33, 25), (6, -22)),
    'megidramon': ('Megidramon', (-6, 36), (28, -38)),
    'renamon': ('Renamon', (-5, 4), (0, -2)),
    'kyubimon': ('Kyubimon', (-1, 34), (34, -38)),
    'taomon': ('Taomon', (9, 0), (0, -12)),
    'doumon': ('Doumon', (9, 0), (0, -12)),
    'sakuyamon': ('Sakuyamon', (3, 21), (17, -26)),
    'kuzuhamon': ('Kuzuhamon', (2, 21), (17, -26)),
    'goblimon': ('Goblimon', (-4, 12), (10, -13)),
    'bakemon': ('Bakemon', (-4, 0), (1, -8)),
    'monodramon': ('Monodramon', (-7, 0), (14, -10)),
    'kuramon': ('Kuramon', (-12, 0), (4, -4)),
    'knightmon': ('Knightmon', (14, 0), (0, -3)),
    'hagurumon': ('Hagurumon', (6, 8), (0, -9)),
    'dokugumon': ('Dokugumon', (-1, 18), (16, -26)),
    'devimon': ('Devimon', (-1, 13), (0, -20)),
    'ogremon': ('Ogremon', (29, 19), (6, -14)),
    'beelzebumon': ('Beelzebumon', None, (0, -3)),
}
#: 让立绘从同色的底纹里跳出来的浅色描边。
RIM = (252, 251, 247, 255)


def load(name: str) -> Image.Image:
    base, table = RECOLORS.get(name, (name, {}))
    image = Image.open(next(SOURCE.glob(f'*/{base}.gif'))).convert('RGBA')
    return recolor(image.crop(image.getbbox()), table)


def figure(name: str, corner: tuple[int, int]) -> Image.Image:
    """裁出上半身，外面描一圈浅色边。"""
    whole = load(name)
    wide = Image.new('RGBA', (whole.width + 2, whole.height + 2))
    solid = Image.new('RGBA', whole.size, RIM)
    alpha = whole.getchannel('A').point(lambda a: 255 if a else 0)
    for dx, dy in ((0, 1), (2, 1), (1, 0), (1, 2)):
        wide.paste(solid, (dx, dy), alpha)
    wide.paste(whole, (1, 1), alpha)
    cell = Image.new('RGBA', FIGURE)
    cell.paste(wide, (-corner[0], -corner[1]))
    return cell


def head(name: str, offset: tuple[int, int]) -> Image.Image:
    whole = load(name)
    cell = Image.new('RGBA', (HEAD, HEAD))
    cell.paste(whole, ((HEAD - whole.width) // 2 + offset[0], 3 + offset[1]), whole)
    return cell


def main() -> None:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT
    groups = {
        'motif': ((SIZE, SIZE), {name: draw().image() for name, draw in MOTIFS.items()}),
        'figure': (FIGURE, {form: figure(name, corner) for form, (name, corner, _) in FORMS.items() if corner}),
        'head': ((HEAD, HEAD), {form: head(name, offset) for form, (name, _, offset) in FORMS.items()}),
    }
    places: dict[str, dict] = {}
    images: list[tuple[Image.Image, tuple[int, int]]] = []
    top = 0
    for kind, ((w, h), pictures) in groups.items():
        cols = WIDTH // w
        places[kind] = {'w': w, 'h': h, 'top': top, 'cols': cols, 'ids': list(pictures)}
        for i, picture in enumerate(pictures.values()):
            images.append((picture, (i % cols * w, top + i // cols * h)))
        top += -(-len(pictures) // cols) * h
    sheet = Image.new('RGBA', (WIDTH, top))
    for picture, place in images:
        sheet.paste(picture, place)
    target = out / 'public/cards.webp'
    target.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(target, lossless=True, quality=100, method=6)
    target = out / 'src/game/card-art.json'
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(places, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('，'.join(f'{kind} {len(place["ids"])}' for kind, place in places.items()), sheet.size)


if __name__ == '__main__':
    main()
