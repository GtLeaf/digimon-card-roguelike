# 数码旅途

当前版本：**v0.9.0**（2026-12-30）。规则、内容与当前边界见[项目说明](docs/项目说明.md)。

面向手机竖屏的数码兽卡牌冒险。敌人这一回合要做的事全部摆在时间轴上：每张牌有耗时，抢在敌人前面打断，卡着点防御；攒够羁绊就进化一回合，整手牌一起翻到更强的一面。开局选基尔兽或妖狐兽，前两战怎么打决定能走哪条进化路线，不同路线从不同的卡池里抽牌；趁敌人露出破绽时击败它，还能拿到它的一张牌。一局六场战斗。使用 React、TypeScript 和 Vite，进度保存在当前浏览器。

v0.9.0 只改界面：所有数码兽在每个画面里都用同一个比例，战斗画面少了约四成东西；v0.5.0 以来没打完的对局可以接着打。v0.8.0 按试玩意见改了进化、卡面和敌人牌，并让基尔兽容易一些。v0.7.0 给每类牌加上音效和像素打击效果，声音可以在设置里关掉；v0.6.0 重做了全部界面。v0.5.0 加入第二位搭档、四条进化路线和各自的卡池，进化改为只持续一回合；v0.4.0 未打完的对局不能继续，战绩保留。v0.3.0 及以前的五章探索版已从代码中移除，文档归档在 [docs/legacy/](docs/legacy/README.md)，旧存档不会被读取或删除。

## 开始试玩

```sh
npm install
npm run dev
```

电脑访问 http://localhost:5177/ 。手机与电脑连接同一 Wi-Fi，访问启动时显示的 Network 地址；电脑需保持运行。不同浏览器、不同访问地址分别保存进度。

`npm run build` 生成 `dist/`，`npm run preview` 检查构建结果。不支持直接双击 HTML 运行。

## 离线游玩与安装

发布后，首次联网访问正式 HTTPS 游戏地址，等待标题页或设置显示 **可离线游玩**。随后可以断网、关闭页面再打开，继续这一局或开始新局。

Android 可在设置中点击「安装数码旅途」（浏览器支持时显示），也可使用浏览器安装菜单。iPhone／iPad 使用 Safari 的「分享 → 添加到主屏幕」。安装到主屏幕与离线资源准备是独立步骤，须确认资源准备完成。

联网发现新版本后，会先下载再提示更新；战斗中不弹提示，可以从菜单里的设置更新。多个游戏窗口同时打开时需先关闭其他窗口。下载失败仍可使用已缓存的旧版。

进度每一步自动保存在当前浏览器，没有导出／导入；可在设置里申请「保护本地进度」，但主动清除站点数据仍会删除资源和存档。

手机访问普通局域网 HTTP 开发地址不提供离线安装；日常开发服务器不注册离线缓存。

离线浏览器回归使用独立构建与测试存储，不修改试玩存档：

```sh
npx playwright install chromium
npm run test:offline
# 本机已有 Google Chrome 时也可使用：
PWA_BROWSER_CHANNEL=chrome npm run test:offline
```

结果与手机视口截图保存在 `docs/reports/offline/`，说明见[离线验收记录](docs/reports/offline/README.md)。

## 文档入口

| 内容 | 入口 |
| --- | --- |
| 当前玩法、内容、难度对照、存档与边界 | [项目说明](docs/项目说明.md) |
| 时间轴战斗的完整设计、卡池与进化路线、各轮验证 | [重设计方案](docs/design/重设计方案.md) |
| 全部文档 | [文档索引](docs/README.md) |
| 素材位置与来源 | [素材目录](docs/assets/素材目录.md) |
| v0.3.0 及以前的文档与报告 | [旧版归档](docs/legacy/README.md) |

## 开发与验证

```sh
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
```

改动卡牌或敌人数值后，用自动打法跑多种子对照，确认难度没有跑偏：

```sh
npm run sim -- --count 300 --offset <没用过的偏移> --label <标签>
```

带 `--label` 时结果写入 `docs/reports/pools-<标签>.{md,json}`。`--suite routes,goals,loot,cards,rules,decks` 只跑其中几组：各路线通关率、进化条件、敌人牌、每张牌的强弱、规则对照、卡组是否雷同。

界面用的像素字体只裁剪出游戏用到的字。文案里出现新的字时，`npm test` 会列出缺哪些，按 [tools/build_font.py](tools/build_font.py) 开头的说明重新裁剪即可。

### 代码结构

| 目录 | 内容 |
| --- | --- |
| `src/game/` | 规则层，不引用界面代码：战斗引擎 `battle.ts`、一局的流程 `session.ts`、卡牌／搭档／路线／敌人／关卡 `content.ts` |
| `src/sim/` | 自动打法与多种子对照，只被测试和 `tools/simulate.mjs` 使用 |
| `src/ui/` | 战斗画面与刷卡轨道、卡牌、进化条件、各阶段页面、弹层、像素图标、结算回放、音效与打击效果、预览与文案、离线与更新面板、存档、界面样式 |
| `src/App.tsx` | 根组件：切换页面、自动存档与各弹层 |
| `src/pwa/` | 离线资源、安装与更新 |
| `src/styles/` | 全局重置、基础变量与序列帧动画 |
| `tests/` | 规则、内容、流程、存档、音效与打击效果的测试 |
| `tools/` | 多种子对照、离线浏览器验收，以及精灵、卡面、字体、图标与背景的生成脚本 |

推送到 `main` 时，CI 先运行类型检查、lint、格式检查与全部测试，全部通过后才构建发布。

## 发布到 GitHub Pages

在仓库的 Settings → Pages 中，将 Build and deployment 的 Source 设为 **GitHub Actions**。推送到 `main` 后，`.github/workflows/deploy.yml` 会安装依赖、运行检查与测试，通过后按 `/digimon-card-roguelike/` 路径构建，并发布 `dist/`。可在 Actions 页面查看部署结果；不要选择从 `main` 根目录直接发布，那里是需要构建的源码。

`public/` 会整个下载到玩家手机上供离线使用，只放当前版本用到的素材；原始素材和暂时用不到的素材在 `assets/`。第三方原始 README 和校验文件保留在素材包内。[来源声明](public/THIRD_PARTY_NOTICES.txt) 随正式构建提供。
