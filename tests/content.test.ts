import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyAction,
  cardFace,
  cloneBattle,
  defaultKeep,
  legalActions,
  ROUND_TICKS,
} from '../src/game/battle';
import type { Action, Enemy } from '../src/game/types';
import {
  ABILITIES,
  baseId,
  cardDef,
  CARDS,
  cardsFor,
  DECK_SIZE,
  ENEMIES,
  evolvedForm,
  FORM_NAMES,
  formsOf,
  GAUNTLET,
  growsInto,
  lootOf,
  PARTNER_IDS,
  PARTNERS,
  poolCards,
  ROUTES,
  usersOf,
} from '../src/game/content';
import { newSession, sessionAct } from '../src/game/session';
import art from '../src/game/card-art.json';
import sprites from '../src/game/sprites.json';
import {
  cardsAt,
  coach,
  defaultTick,
  describeEnemyAction,
  describeSelection,
  effectText,
  evolvedText,
  keptCards,
  previewAction,
  shelvesOf,
  summarize,
  toAction,
} from '../src/ui/view';
import { spriteSize } from '../src/ui/Sprite';

/**
 * 目录下全部文件名。public/ 会整个下载到玩家手机上供离线使用：
 * 少放会缺图，多放会拖慢首次离线准备，暂时用不到的素材放 assets/spare/。
 */
const filesIn = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();

describe('内容完整性', () => {
  it('起始牌组 12 张且只有起始牌，利爪够换成两张核心牌；通用池与每种能力各 10 张', () => {
    for (const { deck, routes } of Object.values(PARTNERS)) {
      expect(deck).toHaveLength(DECK_SIZE);
      expect(deck.every((id) => CARDS[id].pool === 'starter')).toBe(true);
      expect(deck.filter((id) => id === 'claw').length).toBeGreaterThan(2);
      // 核心牌是主要能力的牌，不靠别的牌长成。
      for (const { core, abilities } of routes.map((id) => ROUTES[id]))
        for (const id of core) {
          expect(CARDS[id].pool).toBe(abilities[0]);
          expect(CARDS[id].base).toBeUndefined();
        }
    }
    for (const pool of ['common', ...ABILITIES] as const) expect(poolCards(pool)).toHaveLength(10);
  });

  it('能力牌都写明从哪个阶段开放，别的牌不写', () => {
    for (const { id, pool, stage, base } of Object.values(CARDS)) {
      const ability = ABILITIES.some((name) => name === pool);
      expect([1, 2, 3].includes(stage!), id).toBe(ability);
      if (base) expect(ability, id).toBe(true);
    }
  });

  it('同一位搭档的两条路线没有相同的能力，会同一种能力的抽得到同一批牌', () => {
    for (const { routes } of Object.values(PARTNERS)) {
      const all = routes.flatMap((id) => ROUTES[id].abilities);
      expect(new Set(all).size).toBe(all.length);
    }
    expect(usersOf('heatwave')).toEqual([
      'growlmon',
      'blackwargrowlmon',
      'megidramon',
      'kyubimon',
      'taomon',
      'sakuyamon',
    ]);
    expect(usersOf('devour')).toEqual(['megidramon', 'sakuyamon']);
    // 火球只有基尔兽有，由它长成的牌也就只有这一边拿得到。
    expect(usersOf('magma')).toEqual(['blackwargrowlmon', 'megidramon']);
  });

  it('每张特殊牌都长得出来，而且不早于它的底牌', () => {
    const specials = Object.values(CARDS).filter((card) => card.base);
    expect(specials.length).toBeGreaterThan(0);
    for (const { id, base, stage } of specials) {
      expect(usersOf(id), id).not.toEqual([]);
      expect(growsInto(base!), id).toContain(id);
      expect(CARDS[base!].stage ?? 1, id).toBeLessThanOrEqual(stage!);
    }
    // 升级过的底牌也算同一张。
    expect(growsInto('rock+')).toEqual(growsInto('rock'));
  });

  it('每进化一个阶段都开放新牌，每条路线每个阶段都有够抽的能力牌', () => {
    for (const { id: partner, routes } of Object.values(PARTNERS))
      for (const route of routes) {
        const pools = [
          cardsFor(partner, null, 1),
          cardsFor(partner, route, 2),
          cardsFor(partner, route, 3),
        ].map((ids) => ids.map(baseId).filter((id) => CARDS[id].stage && !CARDS[id].base));
        // 一次给两张、同一场连抽两次不重复，所以至少要四张。
        expect(pools[1].length, route).toBeGreaterThanOrEqual(4);
        for (const i of [1, 2])
          expect(
            pools[i].some((id) => CARDS[id].stage === i + 1),
            `${route} ${i + 1}`,
          ).toBe(true);
      }
  });

  it('敌人牌各来自一种敌人，每场只能用一次；只有首领不掉牌', () => {
    const cards = Object.values(CARDS);
    const loot = cards.filter((card) => card.pool === 'loot');
    expect(loot.every((card) => card.exhaust)).toBe(true);
    const bosses = GAUNTLET.at(-1)!.encounters.flat();
    const others = Object.keys(ENEMIES).filter((id) => !bosses.includes(id));
    expect(loot.map((card) => card.from).sort()).toEqual(others.sort());
    for (const card of loot) expect(lootOf(card.from!)).toBe(card.id);
    // 自己的牌上只画自己。
    expect(cards.filter((card) => card.from && card.pool !== 'loot')).toEqual([]);
  });

  it('两条路线从完全体起就是不同的数码兽，条件都能用起始牌组做到', () => {
    for (const { routes, deck } of Object.values(PARTNERS)) {
      const forms = routes.flatMap((id) => ROUTES[id].forms);
      expect(new Set(forms).size).toBe(4);
      for (const id of routes) {
        const { stat } = ROUTES[id].goal;
        const helps = deck.map(cardDef).filter((card) => {
          if (stat === 'precise') return !!card.shield && card.time > 0;
          if (stat === 'burnCards') return !!card.burn;
          return stat === 'sealCards' ? !!card.seal : (card.delay ?? 0) > 0;
        });
        expect(helps.length, id).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('形态与敌人都有名字和立绘', () => {
    const forms = [
      ...Object.values(PARTNERS).flatMap((partner) => partner.forms),
      ...Object.values(ROUTES).flatMap((route) => route.forms),
    ];
    expect(Object.keys(FORM_NAMES).sort()).toEqual([...forms].sort());
    const used = [...forms, ...Object.keys(ENEMIES)];
    for (const id of used) expect(sprites).toHaveProperty(id);
    expect(filesIn('public/sprites')).toEqual(used.map((id) => `${id}-sheet.png`).sort());
  });

  it('所有数码兽同一个比例，进化后的每个形态都比原来高、也比原来宽', () => {
    for (const { forms, routes } of Object.values(PARTNERS)) {
      const base = spriteSize(forms[0], 1);
      for (const id of [...forms.slice(1), ...routes.flatMap((route) => ROUTES[route].forms)]) {
        const { width, height } = spriteSize(id, 1);
        expect(width, id).toBeGreaterThan(base.width);
        expect(height, id).toBeGreaterThan(base.height);
      }
    }
  });

  it('战斗中的说明只写一行，360px 宽的手机上也写得下', () => {
    // 汉字算一个字宽，数字与字母算半个；360px 减去两边的空，正好放下 23 个 14px 的字。
    const widthOf = (text: string) =>
      [...text].reduce((total, char) => total + (char > '\u00ff' ? 1 : 0.5), 0);
    const lines = Object.values(CARDS).flatMap(({ id, pool }) =>
      (pool === 'loot' ? [id] : [id, `${id}+`]).flatMap((face) =>
        [false, true].map((evolved) =>
          pool === 'loot'
            ? `${cardDef(face).name} ${effectText(cardFace(face, evolved))}`
            : effectText(cardFace(face, evolved), cardDef(face).exhaust),
        ),
      ),
    );
    for (const def of Object.values(ENEMIES)) {
      lines.push(def.trait ?? '');
      for (const action of def.pattern.flat())
        for (const state of ['pending', 'done', 'cancelled'] as const)
          lines.push(describeEnemyAction({ def, strength: 4 } as Enemy, { ...action, state }));
    }
    for (const line of lines) expect(widthOf(line), line).toBeLessThanOrEqual(23);
  });

  it('每张牌都有招式图案，掉牌的敌人都有出招的样子，时间轴上的都有头像', () => {
    expect([...art.motif.ids].sort()).toEqual(Object.keys(CARDS).sort());
    const forms = Object.keys(FORM_NAMES);
    // 自己的牌只画招式。
    const figures = Object.values(CARDS).flatMap((card) => card.from ?? []);
    expect([...art.figure.ids].sort()).toEqual(figures.sort());
    expect([...art.head.ids].sort()).toEqual([...forms, ...Object.keys(ENEMIES)].sort());
  });

  it('图鉴把每张牌都摆出来一次，没有空着的一层', () => {
    const shelves = (['starter', 'common', ...ABILITIES, 'loot'] as const).flatMap(shelvesOf);
    expect(shelves.flatMap(([, ids]) => ids).sort()).toEqual(Object.keys(CARDS).sort());
    for (const [name, ids] of shelves) expect(ids.length, name).toBeGreaterThan(0);
  });

  it('进化图上每位搭档六个形态，写的新牌正是到这一步才拿得到的', () => {
    const shown = new Set<string>();
    for (const partner of PARTNER_IDS) {
      const forms = formsOf(partner);
      expect(forms).toHaveLength(6);
      for (const form of forms) {
        const { id, tier, route } = form;
        expect(evolvedForm(partner, route, tier)).toBe(id);
        const cards = cardsAt(partner, form);
        expect(cards.length, id).toBeGreaterThan(0);
        for (const card of cards) {
          expect(cardsFor(partner, route, tier), card).toContain(card);
          if (tier > 0) {
            const before = cardsFor(partner, tier > 2 ? route : null, tier - 1);
            expect(before, card).not.toContain(card);
            shown.add(card);
          }
        }
      }
    }
    // 每张能力牌都找得到开放它的形态。
    expect([...shown].sort()).toEqual(ABILITIES.flatMap(poolCards).sort());
  });

  it('界面上的字都收进了像素字体', () => {
    // 与 tools/build_font.py 同样的规则：源码里除注释以外的全部字符。
    const text = readdirSync('src', { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
      .map((entry) =>
        readFileSync(join(entry.parentPath, entry.name), 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/(^|\s)\/\/.*/g, ''),
      )
      .join('');
    const font = new Set(readFileSync('assets/vendor/fusion-pixel-font/subset.txt', 'utf8'));
    const missing = [...new Set(text)].filter((char) => !/\s/.test(char) && !font.has(char));
    expect(missing, '缺字时重跑 tools/build_font.py').toEqual([]);
  });

  it('public/ 里没有用不到的素材', () => {
    const code = [
      'index.html',
      'vite.config.ts',
      ...['src/ui', 'src/styles'].flatMap((dir) => filesIn(dir).map((file) => `${dir}/${file}`)),
    ]
      .map((file) => readFileSync(file, 'utf8'))
      .join('\n');
    const unused = filesIn('public').filter(
      (file) => !file.endsWith('-sheet.png') && !code.includes(file),
    );
    expect(unused).toEqual(['THIRD_PARTY_NOTICES.txt']);
  });

  it('关卡里的敌人都存在，行动都在时间轴内', () => {
    for (const stage of GAUNTLET)
      for (const id of stage.encounters.flat()) expect(ENEMIES).toHaveProperty(id);
    for (const enemy of Object.values(ENEMIES))
      for (const action of enemy.pattern.flat()) {
        expect(action.at).toBeGreaterThanOrEqual(action.chargeFrom ?? 1);
        expect(action.at).toBeLessThanOrEqual(ROUND_TICKS);
      }
  });

  it('每张牌两面都有说明与图标，升级后数值确实变化', () => {
    for (const id of Object.keys(CARDS)) {
      const def = cardDef(id);
      expect(effectText(def), id).not.toBe('');
      expect(evolvedText(id), id).not.toBe('');
      for (const parts of [summarize(def), summarize({ ...def, ...def.evo })]) {
        expect(parts.length, id).toBeGreaterThan(0);
        // 手牌最窄时只放得下三行。
        expect(parts.length, id).toBeLessThanOrEqual(3);
      }
      const upgraded = cardDef(`${id}+`);
      expect(upgraded.name).toBe(`${def.name}＋`);
      expect(effectText(upgraded), id).not.toBe(effectText(def));
    }
  });
});

describe('卡面文字', () => {
  it('说明由数值生成，进化面只写不同的部分', () => {
    expect(effectText(CARDS.fireball)).toBe('9 伤害，3 灼烧');
    expect(evolvedText('fireball')).toBe('全体 12 伤害，5 灼烧');
    expect(evolvedText('cannon')).toBe('耗时 2，34 伤害');
    expect(evolvedText('overheat')).toBe('不失去生命，8 灼烧');
    expect(effectText(CARDS.ember)).toBe('6 护盾，场上每 2 层灼烧＋1 护盾');
    expect(effectText(CARDS.mend, CARDS.mend.exhaust)).toBe('回复 3 生命，每场一次');
  });

  it('打全体的牌标在第一项对敌人的效果上', () => {
    expect(effectText(CARDS.heatwave)).toBe('全体 4 伤害，3 灼烧');
    expect(effectText(CARDS.web)).toBe('全体 3 灼烧，全体推迟 1 格');
    const marked = Object.values(CARDS).filter((def) => def.all);
    expect(marked.length).toBeGreaterThan(0);
    for (const def of marked) {
      const parts = summarize(def).filter((part) => part.text.startsWith('全'));
      expect(parts.length, def.id).toBe(1);
      expect(effectText(def), def.id).toContain('全体');
    }
  });

  it('随战况成长的伤害显示当前值', () => {
    const { battle } = newSession(42, 'guilmon');
    const b = battle!;
    b.enemies = b.enemies.slice(0, 1);
    b.enemies[0].burn = 5;
    expect(summarize(CARDS.detonate)[0].text).toBe('3＋');
    expect(summarize(CARDS.detonate, b)[0].text).toBe('28');
    b.counter = true;
    expect(summarize(CARDS.claw, b)[0].text).toBe('12');
  });
});

describe('战斗预览', () => {
  const start = () => newSession(42, 'renamon').battle!;

  it('预览与实际结果一致，且不改动原状态', () => {
    const b = start();
    const before = structuredClone(b);
    const card = b.hand[0];
    const action = { type: 'play', uid: card.uid, target: 0, at: 6 } as const;
    const preview = previewAction(b, action)!;
    expect(b).toEqual(before);
    const real = cloneBattle(b);
    applyAction(real, action);
    expect(preview.battle).toEqual(real);
  });

  it('符印默认放在能踩中敌人行动的最早时刻', () => {
    const b = start();
    b.enemies = b.enemies.slice(0, 1);
    b.enemies[0].actions = [4, 6].map((at) => ({ at, name: '攻击', damage: 5, state: 'pending' }));
    expect(defaultTick(b, CARDS.charm, 2)).toBe(4);
    expect(defaultTick(b, CARDS.charm, 5)).toBe(6);
  });

  it('留牌以玩家指定的为准，空位自动补满', () => {
    const b = start();
    b.hand = ['guard', 'guard', 'charm', 'claw', 'block'].map((id, uid) => ({ uid, id }));
    const auto = keptCards(b, []);
    expect(auto).toHaveLength(2);
    // 指定留下 3 号，另一个空位仍用自动选择补上。
    expect(keptCards(b, [[3, true]])).toEqual([3, auto[0]]);
    expect(keptCards(b, [[auto[0], false]])).not.toContain(auto[0]);
    // 指定超过两张时，保留最后指定的两张。
    expect(
      keptCards(b, [
        [0, true],
        [1, true],
        [3, true],
      ]),
    ).toEqual([1, 3]);
  });

  it('逐条记录经过不影响结算，最后一条之后的状态与结果一致', () => {
    for (const partner of ['guilmon', 'renamon'] as const)
      for (let seed = 1; seed <= 15; seed++) {
        const s = newSession(seed, partner);
        for (let step = 0; step < 80 && s.phase === 'battle'; step++) {
          const b = s.battle!;
          // 按步数轮流选，出牌、进化与结束回合都会走到。
          const plays = legalActions(b);
          const action: Action =
            step % 5 && plays.length
              ? plays[(seed + step) % plays.length]
              : { type: 'end', keep: defaultKeep(b).slice(0, 2) };
          const plain = structuredClone(s);
          const seen: { hp: number; foes: number[] }[] = [];
          expect(sessionAct(plain, action)).toBe(true);
          sessionAct(s, action, (_, battle) =>
            seen.push({ hp: battle.hp, foes: battle.enemies.map((e) => e.hp) }),
          );
          expect(s).toEqual(plain);
          if (seen.length)
            expect(seen.at(-1)).toEqual({ hp: b.hp, foes: b.enemies.map((e) => e.hp) });
        }
      }
  });

  it('第一场照着指引打总能赢，推荐的牌都打得出', () => {
    for (const partner of ['guilmon', 'renamon'] as const)
      for (let seed = 1; seed <= 40; seed++) {
        const b = newSession(seed, partner).battle!;
        for (let step = 0; step < 200 && b.outcome === 'ongoing'; step++) {
          const tip = coach(b);
          let action: Action = { type: 'end', keep: defaultKeep(b).slice(0, 2) };
          if (tip.at === 'evolve') action = { type: 'evolve' };
          if (tip.at === 'card') {
            const selection = { kind: 'card', uid: tip.uid! } as const;
            const choice = describeSelection(b, selection)!;
            const at = choice.needsTick
              ? defaultTick(b, choice.effect!, choice.landing)
              : undefined;
            action = toAction(selection, choice.targets?.[0], at);
          }
          expect(applyAction(b, action), tip.text).toBe(true);
        }
        expect(b.outcome).toBe('won');
      }
  });
});
