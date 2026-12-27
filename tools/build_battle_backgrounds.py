"""将 image-gen 背景原图编码成运行时 WebP；需要本机安装 cwebp。

public/ 会整个下载到玩家手机上供离线使用，所以只更新游戏已经用到的背景，其余写进备用目录。
"""
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
manifest_path = ROOT / 'assets/backgrounds/manifest-v1.json'
manifest = json.loads(manifest_path.read_text())
output = ROOT / 'public/backgrounds'
spare = ROOT / 'assets/spare/backgrounds'
for folder in (output, spare):
    folder.mkdir(parents=True, exist_ok=True)
for asset in manifest['assets']:
    source = manifest_path.parent / asset['file']
    name = source.stem + '.webp'
    destination = (output if (output / name).exists() else spare) / name
    subprocess.run([
        'cwebp', '-quiet', '-q', '82', '-m', '6', '-metadata', 'none',
        str(source), '-o', str(destination),
    ], check=True)
    data = destination.read_bytes()
    asset['runtime'] = {
        'file': destination.relative_to(ROOT).as_posix(),
        'bytes': len(data),
        'sha256': hashlib.sha256(data).hexdigest(),
        'encoding': 'cwebp -q 82 -m 6 -metadata none; original dimensions',
    }
    print(f"{asset['name']}: {len(data) / 1024:.1f} KiB")
manifest['status'] = 'files under public/ are used by the game and precached; the rest are kept as spares'
manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
