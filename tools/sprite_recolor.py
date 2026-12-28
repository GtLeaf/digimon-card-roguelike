"""原始素材里没有的形态，由同一个造型换色得到。"""
from __future__ import annotations

from PIL import Image

# 形态 -> (借用造型的精灵, 原色 -> 新色)
RECOLORS: dict[str, tuple[str, dict[str, str]]] = {
    # 道士兽是祭师兽的暗色版，配色参照官方立绘（assets/spare/portraits/doumon.jpg）。
    'Doumon': (
        'Taomon',
        {
            # 毛色与袖子：黄变银白
            'ffff73': 'f3f4ff',
            'f7e773': 'dfe1f2',
            'efde5a': 'c4c8e6',
            'd6b542': '9498c4',
            'b5a531': '9498c4',
            'a58c29': '7b7fae',
            'a5a539': '7b7fae',
            'ad7300': '6a6d9c',
            '846339': '5a5c86',
            '845200': '474a70',
            '6b5a29': '474a70',
            '5a3100': '33344f',
            # 裤子：紫变黑
            'ad84de': '645d78',
            '6b4aad': '3b3548',
            '5a3973': '262130',
            # 袖口：红变紫
            'ef9484': 'b7a3e6',
            'ef3100': '8d74cf',
            'bd1821': '5a4596',
            # 镶边与绣纹：亮黄变暗金
            'ffff00': 'f0c24a',
            'e7e700': 'e8b83a',
            'bdbd21': 'c9962a',
            'c6ad00': 'b8860f',
        },
    ),
}


def recolor(image: Image.Image, table: dict[str, str]) -> Image.Image:
    """按颜色对照表原地换色，透明度不变。"""
    pixels = image.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = pixels[x, y]
            to = table.get(f'{r:02x}{g:02x}{b:02x}') if a else None
            if to:
                pixels[x, y] = (*bytes.fromhex(to), a)
    return image
