// 多种子对照模拟：各档自动打法走完整局，用来校准难度。
// 用法：npm run sim -- --count 300 --offset 0 --label mvp-20261217
// 带 --label 时把结果写入 docs/reports/timeline-<label>.{md,json}；不带只打印。
import { build } from 'esbuild';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const count = Number(arg('--count', '300'));
const offset = Number(arg('--offset', '0'));
const label = arg('--label', '');
if (!Number.isInteger(count) || count < 1 || !Number.isInteger(offset) || offset < 0)
  throw Error('Invalid arguments');
if (label && !/^[a-z0-9-]+$/.test(label)) throw Error('Invalid label');

const temp = await mkdtemp(join(tmpdir(), 'digimon-sim-'));
try {
  const bundle = join(temp, 'simulate.mjs');
  await build({
    entryPoints: [join(root, 'src/sim/simulate.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: bundle,
  });
  const { runSuite, setRules } = await import(pathToFileURL(bundle).href);
  // --rules upkeepBase=0,reEvolve=true,evolveBurst=shield,haste=false 覆盖规则开关做对比。
  const rules = Object.fromEntries(
    arg('--rules', '')
      .split(',')
      .filter(Boolean)
      .map((pair) => {
        const [key, value] = pair.split('=');
        return [key, value === 'true' ? true : value === 'false' ? false : isNaN(+value) ? value : +value];
      }),
  );
  setRules(rules);
  const only = arg('--bots', '') ? arg('--bots', '').split(',') : undefined;
  const started = Date.now();
  const summary = runSuite(count, offset, only);
  const pct = (value) => `${(value * 100).toFixed(1)}%`;
  const num = (value) => value.toFixed(1);
  const lines = [
    `# 时间轴战斗多种子对照${label ? `：${label}` : ''}`,
    '',
    `每种脚本 ${count} 局，种子偏移 ${offset}；各脚本面对相同的阵容、牌序与奖励候选。${Object.keys(rules).length ? `规则覆盖：${JSON.stringify(rules)}。` : ''}`,
    '',
    '| 脚本 | 通关 | 通关率 | 平均过关场数 |',
    '| --- | --- | --- | --- |',
    ...summary.map(
      (bot) => `| ${bot.name} | ${bot.wins}/${bot.runs} | ${pct(bot.winRate)} | ${num(bot.cleared)} |`,
    ),
    '',
    '获胜场次的平均值：',
    '',
    '| 脚本 | 战斗 | 到达 | 胜率 | 失血 | 回合 | 精准防御 | 取消行动 | 进化 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...summary.flatMap((bot) =>
      (args.includes('--brief') ? [] : bot.stages).map(
        (stage) =>
          `| ${bot.name} | ${stage.label} | ${stage.reached} | ${pct(stage.winRate)} | ${num(stage.hpLost)} | ${num(stage.rounds)} | ${num(stage.precise)} | ${num(stage.cancelled)} | ${num(stage.evolutions)} |`,
      ),
    ),
    '',
  ];
  console.log(lines.join('\n'));
  console.log(`耗时 ${((Date.now() - started) / 1000).toFixed(1)} 秒`);
  if (label) {
    const out = join(root, 'docs', 'reports', `timeline-${label}`);
    await writeFile(`${out}.md`, lines.join('\n'));
    await writeFile(`${out}.json`, JSON.stringify({ count, offset, summary }, null, 2) + '\n');
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
