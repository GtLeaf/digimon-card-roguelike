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
  isBlood,
  sealsFrom,
} from '../src/game/battle';
import type { Action, Battle, CardDef, Enemy, Goal } from '../src/game/types';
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
  growsInto,
  lootOf,
  PARTNER_IDS,
  PARTNERS,
  poolCards,
  ROUTE_IDS,
  ROUTES,
  routesFrom,
  usersOf,
} from '../src/game/content';
import { EVENTS, NEST, THANKS } from '../src/game/events';
import { CHAPTERS } from '../src/game/journey';
import { newSession, sessionAct } from '../src/game/session';
import art from '../src/game/card-art.json';
import sprites from '../src/game/sprites.json';
import {
  cardsAt,
  coach,
  defaultTick,
  describeEnemyAction,
  describeSelection,
  comparedParts,
  comparedText,
  effectText,
  evolvedText,
  keptCards,
  previewAction,
  sealTiming,
  shelvesOf,
  summarize,
  toAction,
  wearerOf,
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
      // 走到底的路线都有两张核心牌：是会的能力的牌，不靠别的牌长成。
      for (const { id: route, core = [], next, abilities, cap = 3 } of routesFrom(routes).map(
        (id) => ROUTES[id],
      )) {
        expect(core, route).toHaveLength(next ? 0 : 2);
        for (const id of core) {
          expect(abilities).toContain(CARDS[id].pool);
          expect(CARDS[id].stage).toBeLessThanOrEqual(cap);
          expect(CARDS[id].base).toBeUndefined();
        }
      }
    }
    for (const pool of ['common', ...ABILITIES] as const) expect(poolCards(pool)).toHaveLength(10);
  });

  it('符咒进化后仍是一枚：又快又重，连放两枚留给双符', () => {
    const { time, seal, sealSpan } = cardFace('charm', true);
    expect({ time, seal, sealSpan }).toEqual({ time: 1, seal: 12, sealSpan: undefined });
    expect(cardFace('twinseal', true).sealSpan).toBe(2);
  });

  it('能力牌都写明从哪个阶段开放，别的牌不写', () => {
    for (const { id, pool, stage, base } of Object.values(CARDS)) {
      const ability = ABILITIES.some((name) => name === pool);
      expect([1, 2, 3].includes(stage!), id).toBe(ability);
      if (base) expect(ability, id).toBe(true);
    }
  });

  it('会同一种能力的抽得到同一批牌，隐藏路线不在这里露面', () => {
    expect(usersOf('heatwave')).toEqual([
      'growlmon',
      'blackwargrowlmon',
      'megidramon',
      'kyubimon',
      'taomon',
      'sakuyamon',
    ]);
    expect(usersOf('devour')).toEqual(['megidramon', 'sakuyamon']);
    // 别西卜兽不吸血，斗牛士兽从恶魔兽带过来的到它为止。
    expect(usersOf('clot')).toEqual(['matadormon', 'vamdemon', 'belialvamdemon']);
    expect(usersOf('fang')).toEqual(['matadormon', 'devimon', 'vamdemon', 'belialvamdemon']);
    // 幻影兽停在完全体，抽不到噬能的究极体牌。
    expect(usersOf('banquet')).toEqual(['beelzebumon']);
    // 妖狐兽没有火球，由它长成的牌也就拿不到。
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
      for (const route of routesFrom(routes)) {
        const { tier, next, cap = 3 } = ROUTES[route];
        for (let stage = tier; stage <= (next ? tier : cap); stage++) {
          const direct = cardsFor(partner, route, stage)
            .map(baseId)
            .filter((id) => CARDS[id].stage && !CARDS[id].base);
          // 一次给两张、同一场连抽两次不重复，所以至少要四张。
          expect(direct.length, route).toBeGreaterThanOrEqual(4);
          expect(
            direct.some((id) => CARDS[id].stage === stage),
            `${route} ${stage}`,
          ).toBe(true);
        }
      }
  });

  it('敌人牌各来自一种敌人，只有隐身和霸王拳每场用一次；多数首领和后来的精英没有牌', () => {
    const cards = Object.values(CARDS);
    const loot = cards.filter((card) => card.pool === 'loot');
    expect(loot.filter((card) => card.exhaust).map((card) => card.id)).toEqual([
      'vanish',
      'overlord',
    ]);
    const cardless = [
      'leomon',
      'skullgreymon',
      'andromon',
      'machinedramon',
      'chaosdukemon',
      'beelzebumon',
      'icedevimon',
      'rookchessmon',
    ];
    const others = Object.keys(ENEMIES).filter((id) => !cardless.includes(id));
    expect(loot.map((card) => card.from).sort()).toEqual(others.sort());
    for (const card of loot) expect(lootOf(card.from!)).toBe(card.id);
    // 自己的牌上只画自己。
    expect(cards.filter((card) => card.from && card.pool !== 'loot')).toEqual([]);
  });

  it('每条路线是不同的数码兽，条件都能用起始牌组做到', () => {
    const helps: Record<Goal['stat'], (card: CardDef) => boolean> = {
      precise: (card) => !!card.shield && card.time > 0,
      burnCards: (card) => !!card.burn,
      sealCards: (card) => !!card.seal,
      delayCards: (card) => (card.delay ?? 0) > 0,
      bloodCards: isBlood,
      // 取消行动靠打出破绽，攒满羁绊靠精准防御，都不需要特定的牌。
      cancelled: (card) => !!card.damage,
      rushBond: (card) => !!card.shield && card.time > 0,
      spent: (card) => !!card.spend,
    };
    for (const { routes, deck } of Object.values(PARTNERS)) {
      const all = routesFrom(routes);
      const forms = all.flatMap((id) => ROUTES[id].forms);
      expect(new Set(forms).size).toBe(forms.length);
      for (const id of all) {
        const { goal, tier } = ROUTES[id];
        // 第一次选没有条件时，后面还会再选一次。
        if (!goal) expect(ROUTES[id].next!.length, id).toBeGreaterThan(1);
        // 吸血牌开局没有，选上一段时换来一张，其余靠抽。
        else if (goal.stat === 'bloodCards')
          for (const from of all.filter((prev) => ROUTES[prev].next?.includes(id)))
            expect(isBlood(cardDef(ROUTES[from].swap!.to)), from).toBe(true);
        else expect(deck.map(cardDef).filter(helps[goal.stat]).length, id).toBeGreaterThan(1);
        for (const next of ROUTES[id].next ?? []) expect(ROUTES[next].tier).toBe(tier + 1);
      }
      // 不看条件也总有路可走。
      expect(routes.some((id) => !ROUTES[id].secret)).toBe(true);
    }
    // 每条路线都有人走得到。
    const reachable = Object.values(PARTNERS).flatMap(({ routes }) => routesFrom(routes));
    expect(reachable.sort()).toEqual([...ROUTE_IDS].sort());
  });

  it('形态与敌人都有名字和立绘', () => {
    const forms = [
      ...Object.values(PARTNERS).flatMap((partner) => partner.forms),
      ...Object.values(ROUTES).flatMap((route) => route.forms),
    ];
    expect(Object.keys(FORM_NAMES).sort()).toEqual([...forms].sort());
    const figures = [...NEST, ...EVENTS, ...THANKS].map(({ figure }) => figure);
    // 事件里的东西由界面画，不算；几处共用同一只的，立绘只有一份。
    const met = figures.filter((id) => id && !['computer', 'spring', 'bin'].includes(id));
    const used = [...new Set([...forms, ...Object.keys(ENEMIES), ...met])];
    for (const id of used) expect(sprites).toHaveProperty(id);
    expect(filesIn('public/sprites')).toEqual(used.map((id) => `${id}-sheet.png`).sort());
  });

  it('所有数码兽同一个比例，进化后的每个形态都比原来高、也比原来宽', () => {
    for (const { forms, routes } of Object.values(PARTNERS)) {
      const base = spriteSize(forms[0], 1);
      const later = routesFrom(routes).flatMap((route) => ROUTES[route].forms);
      for (const id of [...forms.slice(1), ...later]) {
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
    const b = newSession(42, 'renamon').battle!;
    const lines = Object.keys(CARDS).flatMap((id) =>
      [id, `${id}+`].flatMap((face) =>
        [false, true].flatMap((evolved) => {
          const effect = cardFace(face, evolved);
          // 放符印的牌在战斗里说的是何时触发，本回合和下回合的每一格都要写得下。
          return effect.seal
            ? [0, 6].flatMap((landing) =>
                [1, 2, 3, 4, 5, 6].map((at) => sealTiming(b, sealsFrom(b, effect, at, landing))),
              )
            : effectText(effect, cardDef(face).exhaust);
        }),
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

  it('特殊牌以外的都有招式图案，掉牌的敌人都有出招的样子，时间轴上的都有头像', () => {
    const plain = Object.values(CARDS).filter((card) => !card.base && !card.guest);
    expect([...art.motif.ids, ...art.bust.ids].sort()).toEqual(plain.map((card) => card.id).sort());
    // 满幅的画只给这些牌，不用图案的几张也得有影子可露。
    for (const id of [...art.scene.ids, ...art.scene.full]) expect(art.motif.ids, id).toContain(id);
    for (const id of art.scene.full) expect(art.scene.ids, id).toContain(id);
    const forms = Object.keys(FORM_NAMES);
    // 自己的牌只画招式。
    const figures = Object.values(CARDS).flatMap((card) => card.from ?? []);
    expect([...art.figure.ids].sort()).toEqual(figures.sort());
    const guests = Object.values(CARDS).flatMap((card) => card.guest ?? []);
    const heads = new Set([...forms, ...Object.keys(ENEMIES), ...guests]);
    expect([...art.head.ids].sort()).toEqual([...heads].sort());
  });

  it('特殊牌上画的是自己的数码兽，走哪条路线都有画，没走过的隐藏路线不露面', () => {
    const drawn = new Set<string>();
    for (const { id, base } of Object.values(CARDS)) {
      if (!base) continue;
      for (const partner of PARTNER_IDS) {
        const anyone = wearerOf(id, { partner, route: null, found: [] });
        expect(art.portrait.ids, id).toContain(anyone);
        expect(anyone).not.toBe('beelzebumonblaster');
        for (const route of routesFrom(PARTNERS[partner].routes)) {
          const { next, cap = 3 } = ROUTES[route];
          if (next || !cardsFor(partner, route, cap).includes(id)) continue;
          const mine = wearerOf(`${id}+`, { partner, route, found: [] });
          expect(ROUTES[route].forms, `${route} ${id}`).toContain(mine);
          drawn.add(mine);
        }
      }
    }
    const guests = Object.values(CARDS).flatMap((card) => card.guest ?? []);
    expect([...drawn, ...guests].sort()).toEqual([...art.portrait.ids].sort());
    // 完全体的牌和究极体的牌画的不是同一个。
    const duke = { partner: 'guilmon', route: 'duke', found: [] } as const;
    expect(wearerOf('bash', { ...duke, found: [] })).toBe('wargrowlmon');
    expect(wearerOf('royal', { ...duke, found: [] })).toBe('dukemon');
    // 不在途中时先画开放过的：余烬护甲三位搭档里有两位拿得到。
    const idle = { partner: 'impmon', route: null } as const;
    // 斗牛士兽的吸血是带过来的，画的是吸血魔兽。
    expect(wearerOf('bats', { ...idle, found: [] })).toBe('vamdemon');
    expect(wearerOf('ember', { ...idle, found: ['sakuyamon'] })).toBe('sakuyamon');
  });

  it('管狐只有妖狐兽拿得到，别人一路上都抽不到', () => {
    for (const partner of PARTNER_IDS)
      for (const { route, until } of formsOf(partner))
        if (partner !== 'renamon')
          expect(cardsFor(partner, route, until), `${route}`).not.toContain('pipefox');
    expect(cardsFor('renamon', 'kuzuha', 2)).toContain('pipefox');
  });

  it('图鉴把每张牌都摆出来一次，没有空着的一层', () => {
    const shelves = (['starter', 'common', ...ABILITIES, 'loot'] as const).flatMap(shelvesOf);
    expect(shelves.flatMap(([, ids]) => ids).sort()).toEqual(Object.keys(CARDS).sort());
    for (const [name, ids] of shelves) expect(ids.length, name).toBeGreaterThan(0);
  });

  it('进化图上写的新牌正是到这一步才拿得到的', () => {
    const shown = new Set<string>();
    for (const partner of PARTNER_IDS) {
      const forms = formsOf(partner);
      expect(forms).toHaveLength(partner === 'impmon' ? 9 : 6);
      for (const form of forms) {
        const { id, tier, until, route } = form;
        expect(evolvedForm(partner, route, tier)).toBe(id);
        const cards = cardsAt(partner, form);
        expect(cards.length, id).toBeGreaterThan(0);
        for (const card of cards) {
          expect(cardsFor(partner, route, until), card).toContain(card);
          if (tier > 0) {
            const earlier = route && ROUTES[route].tier < tier ? route : null;
            const before = cardsFor(partner, earlier, tier - 1);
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

  it('三章里的敌人都存在、都用得上，行动都在时间轴内', () => {
    const met = CHAPTERS.flatMap(({ opening, fights, elites, bosses }) =>
      [opening, fights, elites, bosses].flat(2),
    );
    expect([...new Set(met)].sort()).toEqual(Object.keys(ENEMIES).sort());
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
    expect(evolvedText('overheat')).toBe('不失去生命，9 灼烧');
    expect(effectText(CARDS.ember)).toBe('6 护盾，场上每 3 层灼烧＋1 护盾');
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
    expect(summarize(CARDS.detonate)[0].text).toBe('5＋');
    expect(summarize(CARDS.detonate, b)[0].text).toBe('45');
    b.counter = true;
    expect(summarize(CARDS.claw, b)[0].text).toBe('12');
  });

  it('随战况成长的护盾显示当前值，和打出后得到的一样多', () => {
    const shown = (
      id: string,
      partner: 'guilmon' | 'renamon' | 'impmon',
      set: (b: Battle) => void,
    ) => {
      const b = newSession(42, partner).battle!;
      b.enemies = b.enemies.slice(0, 1);
      b.enemies[0].actions = [];
      set(b);
      b.hand = [{ uid: 900, id }];
      const text = summarize(cardFace(id, false), b).find((part) => part.icon === 'shield')!.text;
      expect(applyAction(b, { type: 'play', uid: 900, target: 0 }), id).toBe(true);
      expect(`${b.block}`, id).toBe(text);
      return text;
    };
    expect(summarize(CARDS.veil)[0].text).toBe('4＋');
    expect(shown('veil', 'impmon', (b) => (b.charge = 6))).toBe('10');
    expect(shown('bloodwing', 'impmon', (b) => (b.paid = 3))).toBe('15');
    expect(shown('ember', 'guilmon', (b) => (b.enemies[0].burn = 6))).toBe('8');
    expect(shown('devour', 'guilmon', (b) => (b.enemies[0].burn = 4))).toBe('10');
    expect(shown('drain', 'renamon', (b) => (b.enemies[0].delayed = 2))).toBe('9');
    // 打谁还没定时，吞焰得到多少说不准。
    const two = newSession(42, 'guilmon').battle!;
    two.enemies = [two.enemies[0], structuredClone(two.enemies[0])];
    expect(summarize(CARDS.devour, two)[0].text).toBe('2＋');
  });
});

describe('升级前后的数字', () => {
  const ids = Object.keys(CARDS);

  it('每张牌升级后，卡面和两面的说明上都看得出变化', () => {
    for (const id of ids) {
      const up = `${id}+`;
      const parts = comparedParts(cardFace(id, false), cardFace(up, false));
      expect(
        parts.some((part) => part.was && part.was !== part.value),
        id,
      ).toBe(true);
      const sides = [id, up].map((card) => [
        effectText(cardDef(card), cardDef(card).exhaust),
        evolvedText(card),
      ]);
      for (const side of [0, 1]) {
        const changes = comparedText(sides[0][side], sides[1][side]);
        expect(
          changes.some((part) => part.was || part.fresh),
          id,
        ).toBe(true);
        // 去掉原来的数字，剩下的就是升级后的那一句。
        expect(changes.map((part) => part.text).join('')).toBe(sides[1][side]);
      }
    }
  });

  it('主要数字、次要数字、上限和新添的一项都写对', () => {
    const shown = (id: string) =>
      comparedParts(cardFace(id, false), cardFace(`${id}+`, false))
        .filter((part) => part.was)
        .map((part) => `${part.was}→${part.value}`);
    expect(shown('claw')).toEqual(['6→8']);
    expect(shown('shade')).toEqual(['2→3']);
    expect(shown('amplify')).toEqual(['6→8']);
    expect(shown('mirage')).toEqual(['0→3']);
    expect(comparedText('6 伤害', '3 护盾，8 伤害')).toEqual([
      { text: '3 护盾', fresh: true },
      { text: '，' },
      { text: '8', was: '6' },
      { text: ' 伤害' },
    ]);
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

  it('放符印时说清哪一格触发、赶不赶得上敌人出手', () => {
    const b = start();
    b.enemies = b.enemies.slice(0, 1);
    b.enemies[0].actions = [4, 6].map((at) => ({ at, name: '攻击', damage: 5, state: 'pending' }));
    const say = (id: string, at: number, landing = 1) =>
      sealTiming(b, sealsFrom(b, CARDS[id], at, landing));
    expect(say('charm', 4)).toBe('第 4 格触发，赶上敌人出手，伤害翻倍');
    expect(say('charm', 5)).toBe('第 5 格触发，那时没有敌人出手');
    expect(say('charm', 2, 2)).toMatch(/^下轮第 2 格触发，/);
    expect(say('izuna', 4)).toBe('跟住第 4 格的行动，伤害翻倍');
    expect(say('izuna', 5)).toBe('第 5 格触发，那时没有敌人出手');
    expect(sealTiming(b, sealsFrom(b, { seal: 8, sealDelay: 2 }, 4, 1))).toMatch(
      /翻倍并推迟 2 格$/,
    );
    expect(say('array', 3)).toBe('第 3 格起触发 4 次，2 次赶上敌人出手翻倍');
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
    for (const partner of PARTNER_IDS)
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
    for (const partner of PARTNER_IDS)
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
