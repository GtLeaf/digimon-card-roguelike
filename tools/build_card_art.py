#!/usr/bin/env python3
"""把卡面要用的画合成一张图集：招式图案、敌人牌上的敌人、特殊牌上的数码兽、头像。

普通招式图案每张 48×48，半身像按原尺寸单独排。底是透明的。`assets/skill-art/<卡牌编号>.png` 里有画好的就用它
（画法见 docs/assets/卡片美术风格.md），还没有的先用 card_motifs.py 画的旧图案。
换过画法的牌后面另有一张满幅的底景，其中五张整幅都是画，不叠图案（见 card_scenes.py）；`assets/skill-scene/<卡牌编号>.png`
里有画好的就用它。特殊牌没有招式图案，只画数码兽。敌人牌分两层：左下是招式，右上是掉落它的敌人。图案也用来画图鉴里还没见过的牌的影子。
加图、改动图案或裁切位置后重跑：

    /opt/homebrew/opt/python@3.11/bin/python3.11 tools/build_card_art.py

输出 public/cards.webp 与 src/game/card-art.json（各部分的位置）。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import card_scenes
import numpy as np
from card_motifs import MOTIFS
from PIL import Image
from sprite_recolor import RECOLORS, recolor

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'assets/vendor/digimon-ds/original'
PAINTED = ROOT / 'assets/skill-art'
SCENES = ROOT / 'assets/skill-scene'
WIDTH = 768
MOTIF = 48
# 半身像从原精灵左上角取到腰带，保留原始像素和颜色。
BUST = (66, 50)
BUSTS = {'roar': 'Leomon'}
#: 一张招式图案最多用几种颜色。
COLORS = 28
FIGURE = (48, 64)
#: 满幅的画，随卡框等比放大，盖满为止。
SCENE = (56, 72)
#: 特殊牌上的数码兽，和原画一样大；牌窄时两边裁掉，脸在正中。
PORTRAIT = (104, 84)
HEAD = 32

# 形态 -> (精灵, 立绘从哪里裁起, 头像的横纵偏移)。
# 立绘取 48×64，以精灵左上角为原点，让脸落在右上角、不被招式挡住；只有会掉牌的敌人需要。
# 头像默认取精灵正中、头顶贴着上沿，正数让画面往右、往下挪。
FORMS: dict[str, tuple[str, tuple[int, int] | None, tuple[int, int]]] = {
    'guilmon': ('Guilmon', None, (4, -8)),
    'growlmon': ('Growlmon', None, (2, -6)),
    'wargrowlmon': ('WarGrowlmon', None, (12, -20)),
    'blackwargrowlmon': ('BlackWarGrowlmon', None, (14, -20)),
    'dukemon': ('Dukemon', None, (6, -22)),
    'megidramon': ('Megidramon', None, (28, -38)),
    'renamon': ('Renamon', None, (0, -2)),
    'kyubimon': ('Kyubimon', None, (34, -38)),
    'taomon': ('Taomon', None, (0, -12)),
    'doumon': ('Doumon', None, (0, -12)),
    'sakuyamon': ('Sakuyamon', None, (17, -26)),
    'kuzuhamon': ('Kuzuhamon', None, (17, -26)),
    'impmon': ('Impmon', None, (0, -4)),
    'sorcerymon': ('Sorcerymon', None, (-10, -17)),
    'phantomon': ('Phantomon', None, (0, -8)),
    'matadormon': ('Matadormon', None, (18, -30)),
    'vamdemon': ('Vamdemon', None, (0, -10)),
    'belialvamdemon': ('BelialVamdemon', None, (40, -27)),
    'beelzebumonblaster': ('BeelzebumonBlaster', None, (0, -20)),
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
    'mushmon': ('Mushmon', (-4, 0), (0, -17)),
    'clockmon': ('Clockmon', (30, 0), (0, -6)),
    'devidramon': ('Devidramon', (4, 14), (12, -19)),
    'leomon': ('Leomon', None, (0, -4)),
    'skullgreymon': ('SkullGreymon', None, (8, -14)),
    'andromon': ('Andromon', None, (0, -4)),
    'machinedramon': ('Machinedramon', None, (4, -8)),
    'chaosdukemon': ('ChaosDukemon', None, (8, -16)),
    'terriermon': ('Terriermon', None, (0, -2)),
    'icedevimon': ('IceDevimon', None, (0, -6)),
    'gotsumon': ('Gotsumon', (-12, 0), (2, 0)),
    'betamon': ('Betamon', (-5, 16), (3, -23)),
    'gekomon': ('Gekomon', (-9, 4), (1, -12)),
    'seadramon': ('Seadramon', (12, 0), (4, -1)),
    'knightchessmonblack': ('KnightChessmonBlack', (14, 0), (-2, -7)),
    'bishopchessmon': ('BishopChessmon', (30, 20), (-7, -24)),
    'rookchessmon': ('RookChessmon', None, (0, -4)),
}
#: 特殊牌从完全体起才有，画的是拿到它时的形态。
EVOLVED = [
    'wargrowlmon', 'dukemon', 'blackwargrowlmon', 'megidramon',
    'taomon', 'sakuyamon', 'doumon', 'kuzuhamon',
    'phantomon', 'matadormon', 'beelzebumon', 'vamdemon', 'belialvamdemon', 'beelzebumonblaster',
    # 路上的同伴。
    'terriermon',
]
#: 让立绘从同色的底纹里跳出来的浅色描边。
RIM = (252, 251, 247, 255)


def load(name: str) -> Image.Image:
    base, table = RECOLORS.get(name, (name, {}))
    image = Image.open(next(SOURCE.glob(f'*/{base}.gif'))).convert('RGBA')
    if image.getpixel((0, 0)) == (255, 255, 255, 255):
        # 斗牛士兽的原图垫着白底。
        px = np.array(image)
        px[(px[..., :3] > 250).all(-1)] = 0
        image = Image.fromarray(px)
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


def portrait(name: str, offset: tuple[int, int]) -> Image.Image:
    """和头像对准同一张脸，露出更多身子。"""
    whole = load(name)
    cell = Image.new('RGBA', PORTRAIT)
    cell.paste(whole, ((PORTRAIT[0] - whole.width) // 2 + offset[0], 18 + offset[1]), whole)
    return cell


def clean(image: Image.Image) -> Image.Image:
    """缩到 48×48，去掉半透明的边，颜色并成有限的几种，边缘和色块才像点出来的。"""
    image = image.convert('RGBA')
    if image.size != (MOTIF, MOTIF):
        image = image.resize((MOTIF, MOTIF), Image.Resampling.BOX)
    px = np.array(image)
    solid = px[..., 3] >= 128
    colors, back, counts = np.unique(px[solid][:, :3], axis=0, return_inverse=True, return_counts=True)
    points = colors.astype(float)
    # 从最常见的颜色起，每次补上离已选颜色最远的一种：面积很小的点缀色也留得住。
    centers = points[[counts.argmax()]]
    while len(centers) < min(COLORS, len(points)):
        gap = ((points[:, None] - centers[None]) ** 2).sum(-1).min(1)
        centers = np.vstack([centers, points[(gap * counts**0.5).argmax()]])
    for _ in range(12):
        near = ((points[:, None] - centers[None]) ** 2).sum(-1).argmin(1)
        for k in range(len(centers)):
            if (near == k).any():
                centers[k] = np.average(points[near == k], axis=0, weights=counts[near == k])
    near = ((points[:, None] - centers[None]) ** 2).sum(-1).argmin(1)
    result = np.zeros_like(px)
    result[solid, :3] = centers.round()[near][back.reshape(-1)]
    result[solid, 3] = 255
    return Image.fromarray(result)


def motif(name: str) -> Image.Image:
    """画好的图案优先；旧图案小一圈，摆在格子正中。"""
    painted = PAINTED / f'{name}.png'
    if painted.exists():
        return clean(Image.open(painted))
    old = MOTIFS[name]().image()
    cell = Image.new('RGBA', (MOTIF, MOTIF))
    cell.paste(old, ((MOTIF - old.width) // 2, (MOTIF - old.height) // 2))
    return cell


def scene(name: str) -> Image.Image:
    painted = SCENES / f'{name}.png'
    if painted.exists():
        return Image.open(painted).convert('RGBA').resize(SCENE, Image.Resampling.BOX)
    return card_scenes.scene(name)


def main() -> None:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT
    painted = [path.stem for path in sorted(PAINTED.glob('*.png'))]
    if unknown := [name for name in painted if name not in MOTIFS]:
        sys.exit(f'assets/skill-art 里有对不上卡牌编号的图：{unknown}')
    groups = {
        'motif': ((MOTIF, MOTIF), {name: motif(name) for name in MOTIFS}),
        'figure': (FIGURE, {form: figure(name, corner) for form, (name, corner, _) in FORMS.items() if corner}),
        'portrait': (PORTRAIT, {form: portrait(FORMS[form][0], FORMS[form][2]) for form in EVOLVED}),
        'head': ((HEAD, HEAD), {form: head(name, offset) for form, (name, _, offset) in FORMS.items()}),
        'scene': (SCENE, {name: scene(name) for name in card_scenes.IDS}),
        'bust': (BUST, {card: load(name).crop((0, 0, *BUST)) for card, name in BUSTS.items()}),
    }
    places: dict[str, dict] = {}
    images: list[tuple[Image.Image, tuple[int, int]]] = []
    top = 0
    for kind, ((w, h), pictures) in groups.items():
        if kind == 'bust':
            # 半身像按卡框缩放，留透明间隔，避免像素取整时露出上一行头像。
            top += 2
        cols = WIDTH // w
        places[kind] = {'w': w, 'h': h, 'top': top, 'cols': cols, 'ids': list(pictures)}
        for i, picture in enumerate(pictures.values()):
            images.append((picture, (i % cols * w, top + i // cols * h)))
        top += -(-len(pictures) // cols) * h
    # 这两类随卡框缩放，图集宽度不一定是格宽的整数倍。
    places['bust']['sheetWidth'] = places['scene']['sheetWidth'] = WIDTH
    places['scene']['full'] = list(card_scenes.FULL)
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
    print(f'画好的招式图案 {len(painted)}/{len(MOTIFS)}：{"、".join(painted)}')


if __name__ == '__main__':
    main()
