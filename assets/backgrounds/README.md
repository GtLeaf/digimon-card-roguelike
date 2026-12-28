# 五章战斗背景

2026-10-12 使用内置 image_gen 生成并接入游戏。五张均为 1536×1024 PNG，统一像素场景风格，无角色、无文字，保留战斗前景。原图保存在本目录，游戏使用压缩后的 WebP。

| 章节主题 | 背景 | 原图 |
| --- | --- | --- |
| city | 黄昏街道 | [查看](original/chapter-01-dusk-street-v1.png) |
| forest | 数据原野 | [查看](original/chapter-02-data-wilderness-v1.png) |
| steel | 钢铁回廊 | [查看](original/chapter-03-steel-corridor-v1.png) |
| abyss | 暗域裂谷 | [查看](original/chapter-04-dark-rift-v1.png) |
| void | 最终侵蚀区 | [查看](original/chapter-05-final-corruption-v1.png) |

完整提示词、生成来源、原图及运行时文件校验值见 [manifest-v1.json](manifest-v1.json)。

## 游戏接入

> 2026-12-28（v0.6.0）：背景按场次更换。前两场是黄昏街道，第三、四场是数据原野，精英战是暗域裂谷，首领战是最终侵蚀区。钢铁回廊暂时不用，放在 [assets/spare/backgrounds/](../spare/backgrounds)，不进离线包。以下是旧版五章时的记录。

- 运行时资源：[public/backgrounds/](../../public/backgrounds)，五张合计约 299 KiB，保留原尺寸。
- 战斗页按章节主题切换；背景居中裁切铺满战场，上下渐变暗色遮罩保证信息可读。
- 图片加载失败时保留原有场景剪影；首页和地图继续使用各自的场景。
- WebP 已加入 PWA 预缓存，随整包资源准备完成后可离线使用；资源路径兼容子目录部署。
- 重新导出：安装 `cwebp` 后运行 `python3 tools/build_battle_backgrounds.py`，同时更新清单中的运行时校验值。原始 PNG 不修改。
- 开发验收入口：启动开发服务后访问 `/tests/manual/backgrounds.html`，可切换五章及 1–3 位敌人，使用真实战斗组件，不读写玩家存档。
