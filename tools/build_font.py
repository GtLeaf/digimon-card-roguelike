#!/usr/bin/env python3
"""把像素字体裁成游戏用到的字，减小离线包。

界面里出现新的字之后要重跑，否则新字会退回系统字体（npm test 会报出缺哪些字）：

    python3 -m venv /tmp/font && /tmp/font/bin/pip install fonttools brotli
    /tmp/font/bin/python tools/build_font.py
"""
from __future__ import annotations

import re
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
VENDOR = ROOT / 'assets/vendor/fusion-pixel-font'
SOURCE = VENDOR / 'fusion-pixel-12px-proportional-zh_hans.ttf.woff2'
TARGET = ROOT / 'public/fonts/pixel.woff2'
CHARS = VENDOR / 'subset.txt'


def used_chars() -> str:
    """源码里除注释以外的全部字符，另加可打印 ASCII。tests/content.test.ts 用同样的规则核对。"""
    chars = {chr(code) for code in range(0x20, 0x7F)}
    for path in sorted((ROOT / 'src').rglob('*.ts*')):
        text = re.sub(r'/\*.*?\*/', '', path.read_text(encoding='utf-8'), flags=re.S)
        text = re.sub(r'(^|\s)//.*', '', text)
        chars.update(char for char in text if char.isprintable())
    return ''.join(sorted(chars))


def main() -> None:
    chars = used_chars()
    options = subset.Options()
    options.flavor = 'woff2'
    options.layout_features = []
    options.hinting = False
    options.name_IDs = [0, 1, 2, 13, 14]
    font = subset.load_font(str(SOURCE), options)
    missing = [char for char in chars if ord(char) not in font.getBestCmap()]
    if missing:
        raise SystemExit(f'字体里没有这些字：{"".join(missing)}')
    tool = subset.Subsetter(options)
    tool.populate(text=chars)
    tool.subset(font)
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    subset.save_font(font, str(TARGET), options)
    CHARS.write_text(chars + '\n', encoding='utf-8')
    print(f'{len(chars)} 个字，{TARGET.stat().st_size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
