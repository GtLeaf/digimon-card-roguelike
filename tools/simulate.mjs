// 多种子对照模拟：自动打法走完整局，用来校准难度、检查卡牌强弱与卡组同质化。
// 用法：npm run sim -- --suite routes|goals|loot|cards|grow|rules|decks [--count 300] [--offset 0] [--partner impmon] [--label 20261226]
//   routes 各路线 × 各档打法的通关率；goals 进化条件好不好做、能不能引导；loot 每张敌人牌的强弱；
//   cards  每张牌对通关率的提升；grow 特殊牌比它的底牌强多少；rules 换牌、升级、进化时机的对照；
//   decks  通关卡组里的特殊牌张数、集中程度与路线重合度。
// 不带 --suite 时全跑。带 --label 时把结果写入 docs/reports/pools-<label>.{md,json}。
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

if (!isMainThread) {
  const sim = await import(pathToFileURL(workerData.bundle).href);
  sim.configure(workerData.rules, workerData.values);
  parentPort.on('message', (task) => {
    if (!task) return process.exit(0);
    parentPort.postMessage({ key: task.key, runs: sim.runBatch(task.config, task.from, task.count) });
  });
  parentPort.postMessage(null);
} else {
  await main();
}

async function main() {
  const root = dirname(dirname(fileURLToPath(import.meta.url)));
  const args = process.argv.slice(2);
  const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
  const count = Number(arg('--count', '300'));
  const offset = Number(arg('--offset', '0'));
  const label = arg('--label', '');
  const suites = arg('--suite', 'routes,goals,loot,cards,grow,rules,decks').split(',');
  if (!Number.isInteger(count) || count < 1 || !Number.isInteger(offset) || offset < 0)
    throw Error('Invalid arguments');
  if (label && !/^[a-z0-9-]+$/.test(label)) throw Error('Invalid label');
  // --rules evolveCost=3,enemyHp=1.1 覆盖规则开关做对比。
  const rules = Object.fromEntries(
    arg('--rules', '')
      .split(',')
      .filter(Boolean)
      .map((pair) => pair.split('='))
      .map(([key, value]) => [key, Number(value)]),
  );

  const temp = await mkdtemp(join(tmpdir(), 'digimon-sim-'));
  const started = Date.now();
  try {
    const bundle = join(temp, 'simulate.mjs');
    await build({
      entryPoints: [join(root, 'src/sim/simulate.ts')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: bundle,
    });
    const sim = await import(pathToFileURL(bundle).href);
    const nameOf = (route) => sim.ROUTES[route].tag;
    // --partner impmon 只量一位搭档，调数值时用。
    const only = arg('--partner', '');
    const routes = sim.ALL_ROUTES.filter(({ partner }) => !only || partner === only);

    /** 把每组配置拆成小批分给工作线程，返回按配置汇总的对局。 */
    const run = async (configs, perConfig = count) => {
      const chunk = 20;
      const tasks = configs.flatMap((config, key) =>
        Array.from({ length: Math.ceil(perConfig / chunk) }, (_, i) => ({
          key,
          config,
          from: offset + i * chunk,
          count: Math.min(chunk, perConfig - i * chunk),
        })),
      );
      const results = configs.map(() => []);
      // 留两个核给系统，避免整机卡顿。
      const size = Math.max(1, Math.min(tasks.length, availableParallelism() - 2));
      await Promise.all(
        Array.from(
          { length: size },
          () =>
            new Promise((resolve, reject) => {
              const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { bundle, rules } });
              worker.on('message', (message) => {
                if (message) results[message.key].push(...message.runs);
                worker.postMessage(tasks.shift() ?? null);
              });
              worker.on('error', reject);
              worker.on('exit', (code) => (code ? reject(Error(`工作线程退出：${code}`)) : resolve()));
            }),
        ),
      );
      return results;
    };

    const pct = (value) => `${(value * 100).toFixed(1)}%`;
    const num = (value) => value.toFixed(1);
    const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
    const winRate = (runs) => mean(runs.map((r) => +r.won));
    const lines = [
      `# 卡池与进化路线模拟${label ? `：${label}` : ''}`,
      '',
      `每组 ${count} 局，种子偏移 ${offset}；同一种子面对相同的敌人与牌序。${Object.keys(rules).length ? `规则覆盖：${JSON.stringify(rules)}。` : ''}`,
      '',
    ];
    const report = { count, offset, rules };

    if (suites.includes('routes')) {
      const bots = arg('--bots', 'casual,pair,lapse,planner').split(',');
      const builder = arg('--builder', 'smart');
      const configs = routes.flatMap((entry) => bots.map((bot) => ({ ...entry, bot, builder })));
      // 300 局的误差有近 3 个百分点，几条路线之间比不出高下。
      const samples = Math.max(count, 1000);
      const results = await run(configs, samples);
      const names = bots.map((id) => sim.BOTS.find((bot) => bot.id === id).name);
      lines.push(
        '## 各路线通关率',
        '',
        `每条路线 ${samples} 局。`,
        '',
        `| 路线 | ${names.join(' | ')} |`,
        `| --- |${bots.map(() => ' --- |').join('')}`,
        ...routes.map(
          ({ name }, i) =>
            `| ${name} | ${bots.map((_, j) => pct(winRate(results[i * bots.length + j]))).join(' | ')} |`,
        ),
        '',
        `「${names.at(-1)}」在各场战斗的过关率、失血与回合数（只统计获胜场次）：`,
        '',
        `| 路线 | ${sim.GAUNTLET.map((stage) => stage.label).join(' | ')} |`,
        `| --- |${sim.GAUNTLET.map(() => ' --- |').join('')}`,
        ...routes.map(({ name }, i) => {
          const runs = results[i * bots.length + bots.length - 1];
          const cells = sim.GAUNTLET.map((_, stage) => {
            const reached = runs.flatMap((r) => r.battles[stage] ?? []);
            const won = reached.filter((battle) => battle.won);
            return `${pct(won.length / Math.max(1, reached.length))}，－${num(mean(won.map((b) => b.hpLost)))}，${num(mean(won.map((b) => b.rounds)))} 回合`;
          });
          return `| ${name} | ${cells.join(' | ')} |`;
        }),
        '',
        '每场战斗平均触发的机制（同上，第三战起）：',
        '',
        '| 路线 | 精准防御 | 破绽 | 取消行动 | 推迟格数 | 触发符印 | 灼烧伤害占比 | 用掉噬能 | 进化 |',
        '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
        ...routes.map(({ name }, i) => {
          const battles = results[i * bots.length + bots.length - 1].flatMap((r) => r.battles.slice(2));
          const avg = (key) => num(mean(battles.map((b) => b[key])));
          const burned = mean(battles.map((b) => b.burned)) / mean(battles.map((b) => b.damageDealt));
          return `| ${name} | ${avg('precise')} | ${avg('breaks')} | ${avg('cancelled')} | ${avg('delayed')} | ${avg('seals')} | ${pct(burned)} | ${avg('spent')} | ${avg('evolutions')} |`;
        }),
        '',
      );
      report.routes = configs.map((config, i) => ({
        ...config,
        winRate: winRate(results[i]),
        cleared: mean(results[i].map((r) => r.cleared)),
      }));
    }

    if (suites.includes('goals')) {
      // 只看走到岔口之前的那几场，之后用哪条路线、怎么拿牌都不影响结果。
      const pairs = sim.FORKS.filter(({ partner }) => !only || partner === only).flatMap((fork) => [null, ...fork.routes].map((aim) => ({ ...fork, aim })));
      const whole = (fork) =>
        sim.ALL_ROUTES.find(
          ({ partner, path }) =>
            partner === fork.partner && fork.path.every((id, i) => path[i] === id) && path.length > fork.path.length,
        ).path;
      const results = await run(
        pairs.map(({ aim, ...fork }) => ({
          partner: fork.partner,
          path: whole(fork),
          bot: 'pair',
          builder: 'smart',
          ...(aim && { aim }),
        })),
      );
      /** 走到这个岔口的对局。 */
      const met = (i) => results[i].flatMap((r) => (r.open[pairs[i].path.length] ? [r] : []));
      const open = (i, id) => mean(met(i).map((r) => +r.open[pairs[i].path.length].includes(id)));
      lines.push(
        '## 进化条件',
        '',
        '「只想两张」打到岔口时，各路线开放的比例；带箭头的是有意往那条路线打：',
        '',
        '| 岔口 | 打法 | 各路线 | 不止一条 | 之前失血 |',
        '| --- | --- | --- | --- | --- |',
        ...pairs.map(({ partner, path, routes, aim }, i) => {
          const fights = sim.ROUTES[routes[0]].after + 1;
          const lost = mean(results[i].map((r) => r.battles.slice(0, fights).reduce((n, b) => n + b.hpLost, 0)));
          const many = mean(met(i).map((r) => +(r.open[path.length].length > 1)));
          const where = [sim.PARTNERS[partner].name, ...path.map(nameOf)].join('→');
          return `| ${where} | ${aim ? `→ ${nameOf(aim)}` : '随意'} | ${routes.map((id) => `${nameOf(id)} ${pct(open(i, id))}`).join('，')} | ${pct(many)} | ${num(lost)} |`;
        }),
        '',
      );
      report.goals = pairs.map(({ partner, path, routes, aim }, i) => ({
        partner,
        path,
        aim,
        open: Object.fromEntries(routes.map((id) => [id, open(i, id)])),
      }));
    }

    if (suites.includes('loot')) {
      // 每张都从最早能掉到它的下一场带起；另量一遍只在首领战带着，精英的牌本来就只赶得上这一场。
      const bot = arg('--bot', 'pair');
      const boss = sim.GAUNTLET.length - 1;
      const first = (id) =>
        1 + sim.GAUNTLET.findIndex((stage) => stage.encounters.flat().includes(sim.CARDS[id].from));
      const cards = sim.poolCards('loot');
      const groups = [
        { loot: null },
        ...cards.map((loot) => ({ loot, lootFrom: first(loot) })),
        ...cards.filter((id) => first(id) < boss).map((loot) => ({ loot, lootFrom: boss })),
      ];
      const results = await run(
        groups.flatMap((group) =>
          routes.map((entry) => ({ ...entry, bot, builder: 'smart', ...group })),
        ),
      );
      const width = routes.length;
      const rates = groups.map((_, i) =>
        Array.from({ length: width }, (_, j) => winRate(results[i * width + j])),
      );
      const lift = (i) => mean(rates[i]) - mean(rates[0]);
      const signed = (value) => `${value >= 0 ? '＋' : '－'}${Math.abs(value * 100).toFixed(1)}`;
      const table = cards.map((id, i) => ({
        id,
        from: first(id),
        rates: rates[i + 1],
        lift: lift(i + 1),
        bossLift: lift(
          groups.findIndex((group) => group.loot === id && group.lootFrom === boss),
        ),
      }));
      lines.push(
        '## 敌人牌',
        '',
        `「${sim.BOTS.find((entry) => entry.id === bot).name}」打法，从最早能掉到它的下一场起一直带着同一张；最后一列是只在首领战带着：`,
        '',
        `| 敌人牌 | 起 | ${routes.map(({ name }) => name).join(' | ')} | 提升 | 只在首领战 |`,
        `| --- | --- |${routes.map(() => ' --- |').join('')} --- | --- |`,
        `| 不带 | | ${rates[0].map(pct).join(' | ')} | | |`,
        ...table.map(
          (row) =>
            `| ${sim.CARDS[row.id].name}（${sim.ENEMIES[sim.CARDS[row.id].from].name}） | ${sim.GAUNTLET[row.from].label} | ${row.rates.map(pct).join(' | ')} | ${signed(row.lift)} | ${signed(row.bossLift)} |`,
        ),
        '',
      );
      report.loot = table;
    }

    if (suites.includes('cards')) {
      // 随机拿牌：对每次「给出了这张牌」的机会，比较拿与不拿两组的通关率，不受先赢后拿的影响。
      const bot = arg('--bot', 'planner');
      const samples = Number(arg('--card-count', String(count * 4)));
      const results = await run(
        routes.map((entry) => ({ ...entry, bot, builder: 'random' })),
        samples,
      );
      const table = new Map();
      results.forEach((runs, i) => {
        for (const r of runs)
          for (const choice of r.choices)
            for (const id of choice.offers) {
              // 同一池能力牌在不同路线手里不一样强，分开量；选路线之前抽到的也算在后来的路线头上。
              const group =
                sim.CARDS[id].pool === 'common' ? '通用' : routes[i].name;
              const key = `${group}:${id}`;
              const entry = table.get(key) ?? { id, group, taken: [], left: [] };
              // 跳过和拿别的牌都算「没拿」。
              (choice.taken === id ? entry.taken : entry.left).push(+r.won);
              table.set(key, entry);
            }
      });
      const cards = [...table.values()]
        .map((e) => ({
          id: e.id,
          group: e.group,
          name: sim.CARDS[e.id].name,
          taken: e.taken.length,
          lift: mean(e.taken) - mean(e.left),
          error: Math.sqrt(
            (mean(e.taken) * (1 - mean(e.taken))) / Math.max(1, e.taken.length) +
              (mean(e.left) * (1 - mean(e.left))) / Math.max(1, e.left.length),
          ),
        }))
        .sort((x, y) => x.group.localeCompare(y.group) || y.lift - x.lift);
      lines.push(
        '## 每张牌对通关率的提升',
        '',
        `「${sim.BOTS.find((entry) => entry.id === bot).name}」打法、随机拿牌，每条路线 ${samples} 局。基准通关率：${routes.map(({ name }, i) => `${name} ${pct(winRate(results[i]))}`).join('，')}。`,
        '',
        '| 路线 | 卡牌 | 能力 | 来历 | 拿到次数 | 提升 | 标准误 |',
        '| --- | --- | --- | --- | --- | --- | --- |',
        ...cards.map((c) => {
          const { pool, base } = sim.CARDS[c.id];
          return `| ${c.group} | ${c.name}（${c.id}） | ${sim.ABILITY_NAMES[pool] ?? ''} | ${base ? `${sim.CARDS[base].name}长成` : ''} | ${c.taken} | ${c.lift >= 0 ? '＋' : '－'}${Math.abs(c.lift * 100).toFixed(1)} | ${(c.error * 100).toFixed(1)} |`;
        }),
        '',
      );
      report.cards = cards;
    }

    if (suites.includes('grow')) {
      // 都不拿牌，只在特殊牌开放的那一场起换进一张：底牌、特殊牌各跑一遍，差值就是长成的好处。
      const chosen = arg('--only', '').split(',').filter(Boolean);
      const pairs = routes.flatMap((entry) =>
        // 只看主要能力：另一种能力的牌要先有配得上的牌才会给，单独带一张量不出来。
        sim
          .poolCards(sim.ROUTES[entry.route].abilities[0])
          .filter((id) => sim.CARDS[id].base && sim.CARDS[id].stage <= (sim.ROUTES[entry.route].cap ?? 3))
          .filter((id) => !chosen.length || chosen.includes(id))
          .map((id) => ({ entry, id, base: sim.CARDS[id].base })),
      );
      const bot = arg('--bot', 'planner');
      const results = await run(
        pairs.flatMap(({ entry, id, base }) =>
          [base, id].map((card) => ({
            ...entry,
            bot,
            builder: 'skip',
            plant: {
              id: card,
              from: sim.GAUNTLET.findIndex((stage) => stage.tier >= sim.CARDS[id].stage),
            },
          })),
        ),
      );
      const table = pairs.map(({ entry, id, base }, i) => ({
        route: entry.name,
        id,
        base,
        before: winRate(results[i * 2]),
        after: winRate(results[i * 2 + 1]),
      }));
      lines.push(
        '## 特殊牌与底牌',
        '',
        `「${sim.BOTS.find((entry) => entry.id === bot).name}」打法、从不拿牌，从特殊牌开放的那一场起多带一张底牌或特殊牌：`,
        '',
        '| 路线 | 底牌 → 特殊牌 | 带底牌 | 带特殊牌 | 差 |',
        '| --- | --- | --- | --- | --- |',
        ...table.map(
          (row) =>
            `| ${row.route} | ${sim.CARDS[row.base].name} → ${sim.CARDS[row.id].name}（${row.id}） | ${pct(row.before)} | ${pct(row.after)} | ${row.after >= row.before ? '＋' : '－'}${Math.abs((row.after - row.before) * 100).toFixed(1)} |`,
        ),
        '',
      );
      report.grow = table;
    }

    if (suites.includes('rules')) {
      const groups = [
        ['从不拿牌', { bot: 'planner', builder: 'skip' }],
        ['随机拿牌', { bot: 'planner', builder: 'random' }],
        ['按价值拿牌（基准）', { bot: 'planner', builder: 'smart' }],
        ['营地选特训', { bot: 'planner', builder: 'forge' }],
        ['够羁绊就进化', { bot: 'evolveAsap', builder: 'smart' }],
        ['从不进化', { bot: 'evolveNever', builder: 'smart' }],
        ['羁绊估值 3', { bot: 'bond3', builder: 'smart' }],
        ['羁绊估值 8', { bot: 'bond8', builder: 'smart' }],
      ];
      const results = await run(
        groups.flatMap(([, setup]) => routes.map((entry) => ({ ...entry, ...setup }))),
      );
      const width = routes.length;
      lines.push(
        '## 规则对照',
        '',
        `| 做法 | ${routes.map(({ name }) => name).join(' | ')} | 平均 | 平均失血 |`,
        `| --- |${routes.map(() => ' --- |').join('')} --- | --- |`,
        ...groups.map(([name], i) => {
          const rows = results.slice(i * width, (i + 1) * width);
          const lost = mean(rows.flat().map((r) => r.battles.reduce((n, b) => n + b.hpLost, 0)));
          return `| ${name} | ${rows.map((r) => pct(winRate(r))).join(' | ')} | ${pct(winRate(rows.flat()))} | ${num(lost)} |`;
        }),
        '',
      );
      report.rules = groups.map(([name], i) => ({
        name,
        winRate: winRate(results.slice(i * width, (i + 1) * width).flat()),
      }));
    }

    if (suites.includes('decks')) {
      const results = await run(
        routes.map((entry) => ({ ...entry, bot: 'planner', builder: 'smart' })),
      );
      const wins = results.map((runs) =>
        runs.filter((r) => r.won).map((r) => r.deck.map((id) => id.replace('+', ''))),
      );
      const shared = (x, y) => {
        const left = [...y];
        return x.filter((id) => {
          const at = left.indexOf(id);
          if (at >= 0) left.splice(at, 1);
          return at >= 0;
        }).length;
      };
      /** 抽样两两比较，返回平均相同张数。 */
      const overlap = (a, b, same) => {
        const values = [];
        for (let i = 0; i < Math.min(a.length, 150); i++)
          for (let j = same ? i + 1 : 0; j < Math.min(b.length, 150); j++) values.push(shared(a[i], b[j]));
        return mean(values);
      };
      lines.push(
        '## 通关卡组',
        '',
        '平均每套有几张特殊牌，以及出现最多的非起始、非核心牌：',
        '',
        '| 路线 | 通关局数 | 特殊牌 | 出现率前五 |',
        '| --- | --- | --- | --- |',
        ...routes.map(({ route, name }, i) => {
          const seen = new Map();
          for (const deck of wins[i])
            for (const id of new Set(deck))
              if (sim.CARDS[id].pool !== 'starter' && !sim.ROUTES[route].core?.includes(id))
                seen.set(id, (seen.get(id) ?? 0) + 1);
          const top = [...seen].sort((x, y) => y[1] - x[1]).slice(0, 5);
          const grown = mean(wins[i].map((deck) => deck.filter((id) => sim.CARDS[id].base).length));
          return `| ${name} | ${wins[i].length} | ${num(grown)} | ${top.map(([id, n]) => `${sim.CARDS[id].name} ${pct(n / wins[i].length)}`).join('，')} |`;
        }),
        '',
        '任取两套通关卡组，12 张里平均相同的张数：',
        '',
        `| | ${routes.map(({ name }) => name).join(' | ')} |`,
        `| --- |${routes.map(() => ' --- |').join('')}`,
        ...routes.map(
          ({ name }, i) =>
            `| ${name} | ${routes.map((_, j) => num(overlap(wins[i], wins[j], i === j))).join(' | ')} |`,
        ),
        '',
      );
    }

    console.log(lines.join('\n'));
    console.log(`耗时 ${((Date.now() - started) / 1000).toFixed(1)} 秒`);
    if (label) {
      const out = join(root, 'docs', 'reports', `pools-${label}`);
      await writeFile(`${out}.md`, lines.join('\n'));
      await writeFile(`${out}.json`, JSON.stringify(report, null, 2) + '\n');
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
