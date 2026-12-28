#!/usr/bin/env python3
"""从原始数码兽精灵裁出卡面与头像，合成一张图集。

每张牌借用一只数码兽的力量，和动画里「刷卡」的设定一致。改动 CARDS 后重跑：

    /opt/homebrew/opt/python@3.11/bin/python3.11 tools/build_card_art.py

输出 public/cards.webp 与 src/game/card-art.json（每格的位置）。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'assets/vendor/digimon-ds/original'
COLS = 8
CELL = (88, 66)
HEAD = 32

# 牌 -> (数码兽, 放大倍数, 横向偏移, 纵向偏移)。偏移以画面像素计：
# 默认取精灵正中、头顶贴着上沿；正数让画面往右、往下挪。
CARDS: dict[str, tuple[str, int, int, int]] = {
    # 起始牌：成长期
    'claw': ('Bearmon', 2, -8, -4),
    'guard': ('Armademon', 1, 0, 4),
    'block': ('Kamemon', 2, 0, 0),
    'fireball': ('Agumon', 2, 0, 0),
    'rock': ('Gotsumon', 2, 0, 0),
    'leaf': ('Palmon', 2, 0, -34),
    'charm': ('Shamamon', 1, 0, 0),
    'shade': ('Dracmon', 2, 0, 0),
    # 通用池：多为成熟期
    'step': ('Peckmon', 1, 0, 0),
    'roar': ('Leomon', 1, 0, 0),
    'cannon': ('Greymon', 1, 0, 0),
    'flurry': ('Stingmon', 1, 0, -10),
    'sweep': ('Snimon', 1, 4, -8),
    'wall': ('Golemon', 1, 4, 0),
    'rush': ('Clockmon', 1, 0, 0),
    'ram': ('Monochromon', 1, 14, -16),
    'mend': ('MarineAngemon', 1, 0, 4),
    'brace': ('Musyamon', 1, 4, -6),
    # 红莲骑士兽：骑士与守护者
    'aegis': ('Magnamon', 1, 0, 0),
    'lance': ('Dukemon', 1, 0, -14),
    'riposte': ('Knightmon', 1, 0, 0),
    'stance': ('Gaiomon', 1, 0, 0),
    'bulwark': ('RookChessmon', 1, 0, 0),
    'royal': ('Omegamon', 1, 0, 0),
    'bash': ('Guadromon', 1, 0, 0),
    'provoke': ('Etemon', 1, 0, 0),
    'verdict': ('SlashAngemon', 1, 0, 0),
    'holylight': ('Seraphimon', 1, 0, 0),
    # 灭世魔龙兽：火与龙
    'hellfire': ('FlareLizardmon', 1, 0, 0),
    'detonate': ('BomberNanimon', 1, 0, 5),
    'heatwave': ('Phoenixmon', 1, 22, -8),
    'amplify': ('Candmon', 2, 0, -16),
    'ember': ('Volcamon', 1, 0, 0),
    'magma': ('MetalGreymon', 1, -8, -10),
    'overheat': ('SkullGreymon', 1, 0, 0),
    'fangs': ('Firamon', 1, 18, -26),
    'doomsday': ('Megidramon', 1, 8, -14),
    'devour': ('DarkTyrannomon', 1, 0, 0),
    # 沙古牙兽：巫女与术士
    'twinseal': ('Taomon', 1, 0, -2),
    'release': ('Sakuyamon', 1, 2, -12),
    'kagura': ('Lilamon', 1, 0, 0),
    'foxfire': ('Kyubimon', 1, 12, -14),
    'diamond': ('Vajramon', 1, 0, 0),
    'array': ('Wizarmon', 1, -12, 0),
    'yinyang': ('Pandamon', 1, 0, 0),
    'paper': ('Kabukimon', 1, 0, 0),
    'purify': ('Angemon', 1, 0, -14),
    'spear': ('Angewomon', 1, 0, 0),
    # 葛叶兽：诅咒与束缚
    'bind': ('Arachnemon', 1, 0, 0),
    'ambush': ('Kougamon', 1, 0, 0),
    'snare': ('Mummymon', 1, 0, 0),
    'mist': ('Phantomon', 1, 0, 0),
    'drain': ('Vamdemon', 1, 0, 0),
    'pipefox': ('Kudamon', 2, 36, 0),
    'slumber': ('Bakumon', 2, 4, -2),
    'mirage': ('Crescemon', 1, 0, 0),
    'izuna': ('Leppamon', 1, -8, -60),
    'barrier': ('Kuzuhamon', 1, 2, -12),
}
# 时间轴每行开头的头像：(放大倍数, 横向偏移, 纵向偏移)。
HEADS: dict[str, tuple[str, int, int, int]] = {
    'goblimon': ('Goblimon', 1, 10, -13),
    'bakemon': ('Bakemon', 1, 1, -8),
    'monodramon': ('Monodramon', 1, 14, -10),
    'kuramon': ('Kuramon', 1, 4, -4),
    'knightmon': ('Knightmon', 1, 0, -3),
    'hagurumon': ('Hagurumon', 1, 0, -9),
    'dokugumon': ('Dokugumon', 1, 16, -26),
    'devimon': ('Devimon', 1, 0, -20),
    'ogremon': ('Ogremon', 1, 6, -14),
    'beelzebumon': ('Beelzebumon', 1, 0, -3),
    'guilmon': ('Guilmon', 1, 4, -8),
    'growlmon': ('Growlmon', 1, 2, -6),
    'wargrowlmon': ('WarGrowlmon', 1, 14, -12),
    'dukemon': ('Dukemon', 1, 6, -22),
    'megidramon': ('Megidramon', 1, 22, -36),
    'renamon': ('Renamon', 1, 0, -2),
    'kyubimon': ('Kyubimon', 1, 24, -40),
    'taomon': ('Taomon', 1, 0, -12),
    'sakuyamon': ('Sakuyamon', 1, 12, -24),
    'kuzuhamon': ('Kuzuhamon', 1, 12, -24),
}


def cut(name: str, scale: int, dx: int, dy: int, size: tuple[int, int]) -> Image.Image:
    path = next(SOURCE.glob(f'*/{name}.gif'))
    image = Image.open(path).convert('RGBA')
    image = image.crop(image.getbbox())
    if scale != 1:
        image = image.resize((image.width * scale, image.height * scale), Image.NEAREST)
    cell = Image.new('RGBA', size)
    cell.paste(image, ((size[0] - image.width) // 2 + dx, 3 + dy), image)
    return cell


def main() -> None:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT
    rows = -(-len(CARDS) // COLS)
    sheet = Image.new('RGBA', (COLS * CELL[0], rows * CELL[1] + HEAD))
    for i, (name, scale, dx, dy) in enumerate(CARDS.values()):
        sheet.paste(cut(name, scale, dx, dy, CELL), (i % COLS * CELL[0], i // COLS * CELL[1]))
    for i, (name, scale, dx, dy) in enumerate(HEADS.values()):
        sheet.paste(cut(name, scale, dx, dy, (HEAD, HEAD)), (i * HEAD, rows * CELL[1]))
    target = out / 'public/cards.webp'
    target.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(target, lossless=True, quality=100, method=6)
    index = {
        'size': sheet.size,
        'cell': CELL,
        'cols': COLS,
        'head': HEAD,
        'cards': {card: spec[0] for card, spec in CARDS.items()},
        'heads': list(HEADS),
    }
    target = out / 'src/game/card-art.json'
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(index, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(CARDS)} 张卡面、{len(HEADS)} 个头像，{sheet.size}')


if __name__ == '__main__':
    main()
