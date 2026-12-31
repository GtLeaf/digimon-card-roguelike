import { describe, expect, it } from 'vitest';
import {
  abilitiesOf,
  cardDef,
  CARDS,
  evolvedForm,
  GAUNTLET,
  PARTNER_IDS,
  PARTNERS,
  ROUTE_IDS,
  ROUTES,
} from '../src/game/content';
import {
  campHeal,
  campRest,
  campTrain,
  choices,
  chooseRoute,
  enterRoute,
  gainOf,
  growth,
  newSession,
  openForms,
  openRoutes,
  progress,
  sessionAct,
  sproutsOf,
  takeLoot,
  takeReward,
} from '../src/game/session';
import type { Session } from '../src/game/session';
import type { RouteId } from '../src/game/types';
import { simulateRun } from '../src/sim/run';
import type { RunConfig } from '../src/sim/run';

/** 从头走到这条路线要选的每一段；有几种走法时取第一种。 */
function pathTo(route: RouteId): RouteId[] {
  const before = ROUTE_IDS.find((id) => ROUTES[id].next?.includes(route));
  return before ? [...pathTo(before), route] : [route];
}
const partnerOf = (route: RouteId) =>
  PARTNER_IDS.find((id) => PARTNERS[id].routes.includes(pathTo(route)[0]))!;
const goalOf = (route: RouteId) => ROUTES[route].goal!;
/** 每种条件都做得足足的，哪条路线都开放。 */
const FULL = {
  precise: 99,
  burnCards: 99,
  sealCards: 99,
  delayCards: 99,
  cancelled: 99,
  spent: 99,
  rushBond: 99,
};
/** 清空敌人生命，再出一张牌触发结算，用来快速推进流程。broken 为 true 时在破绽中击败最后一个。 */
function win(s: Session, broken = false) {
  const battle = s.battle!;
  for (const e of battle.enemies.slice(1)) e.hp = 0;
  battle.enemies[0].hp = 1;
  // 清掉时间轴，避免迅捷的举盾挡下这一击。
  battle.enemies[0].actions = [];
  battle.enemies[0].broken = broken;
  battle.hand = [{ uid: 999, id: 'claw' }];
  expect(sessionAct(s, { type: 'play', uid: 999, target: 0 })).toBe(true);
}
/** 一路获胜并跳过奖励，直到指定的阶段。 */
function advance(route: RouteId, phase: Session['phase']) {
  const path = pathTo(route);
  const s = newSession(42, partnerOf(route));
  while (s.phase !== phase || (phase === 'route' && s.path.length < path.length - 1)) {
    if (s.phase === 'battle') win(s);
    else if (s.phase === 'reward') takeReward(s, null);
    else if (s.phase === 'route') enterRoute(s, path[s.path.length]);
    else if (s.phase === 'camp') campRest(s);
    else throw Error(`到不了 ${phase}`);
  }
  return s;
}
const pools = (s: Session) => s.offers.map((id) => CARDS[id].pool);

describe('奖励', () => {
  it('胜利后带走至多 3 点羁绊；选定路线前给两种不同能力的牌和一张通用牌', () => {
    for (const partner of ['guilmon', 'renamon'] as const)
      for (let seed = 0; seed < 20; seed++) {
        const s = newSession(seed, partner);
        s.battle!.bond = 8;
        win(s);
        expect(s).toMatchObject({ phase: 'reward', bond: 3, picks: 1 });
        const [first, second, last] = pools(s);
        expect(abilitiesOf(partner, null)).toEqual(expect.arrayContaining([first, second]));
        expect(first).not.toBe(second);
        expect(last).toBe('common');
        expect(s.offers.map((id) => CARDS[id].stage)).toEqual([1, 1, undefined]);
      }
  });

  it('新牌必须换掉一张旧牌，牌组保持 12 张', () => {
    const s = newSession(42, 'guilmon');
    win(s);
    const [id] = s.offers;
    expect(takeReward(s, 'not-offered', 'claw')).toBe(false);
    expect(takeReward(s, id)).toBe(false);
    expect(takeReward(s, id, 'charm')).toBe(false);
    expect(s.phase).toBe('reward');
    expect(takeReward(s, id, 'claw')).toBe(true);
    expect(s.deck).toHaveLength(12);
    expect(s.deck).toContain(id);
    expect(s.deck.filter((card) => card === 'claw')).toHaveLength(2);
    expect(s).toMatchObject({ phase: 'battle', index: 1 });
  });

  it('抽到已有的牌就升级它，升级后不再出现', () => {
    const s = newSession(42, 'guilmon');
    win(s);
    const [id] = s.offers;
    s.deck[0] = id;
    expect(takeReward(s, id)).toBe(true);
    expect(s.deck).toHaveLength(12);
    expect(s.deck).toContain(`${id}+`);
    expect(s.deck).not.toContain(id);
    for (let seed = 0; seed < 30; seed++) {
      const other = newSession(seed, 'guilmon');
      other.deck[0] = `${id}+`;
      win(other);
      expect(other.offers).not.toContain(id);
    }
  });

  /** 选定路线后反复跳过，收集整局给过的牌；change 可以先改动牌组。 */
  const offered = (route: RouteId, change?: (s: Session) => void) => {
    return Array.from({ length: 40 }, (_, seed) => {
      const s = newSession(seed, partnerOf(route));
      for (const step of pathTo(route)) {
        while (s.phase !== 'route') {
          if (s.phase === 'battle') win(s);
          else takeReward(s, null);
        }
        s.records[0] = { ...s.records[0], ...FULL };
        expect(chooseRoute(s, step)).toBe(true);
      }
      change?.(s);
      const seen: { stage: number; ids: string[] }[] = [];
      while (s.phase === 'reward' || s.phase === 'battle') {
        if (s.phase === 'battle') win(s);
        else {
          seen.push({ stage: GAUNTLET[s.index + 1].tier, ids: s.offers });
          takeReward(s, null);
        }
      }
      return seen;
    }).flat();
  };

  it('选定路线后前两张是能力牌，第三张从通用牌和次要能力里抽，只给已经开放的阶段', () => {
    for (const route of Object.values(ROUTES)) {
      const [main, ...also] = route.abilities;
      // 还要再选一次的只抽到这一阶段，走到底的抽到它的最后一个阶段。
      const last = route.next ? route.tier : (route.cap ?? 3);
      const draws = offered(route.id);
      const kinds = new Set<string>();
      for (const { stage, ids } of draws) {
        const cards = ids.map((id) => CARDS[id]);
        expect(new Set(ids).size).toBe(3);
        // 直接给的都是主要能力的牌，长成的特殊牌两种能力都可以。
        for (const card of cards.slice(0, 2))
          expect(card.base || stage === 1 ? route.abilities : [main]).toContain(card.pool);
        expect(['common', ...(stage === 1 ? [] : also)]).toContain(cards[2].pool);
        for (const card of cards.filter((card) => card.stage)) {
          expect(card.stage).toBeLessThanOrEqual(Math.min(stage, last));
          kinds.add(card.pool);
        }
      }
      // 会的能力都抽得到，最后一个阶段的牌也确实给过。
      expect([...kinds].sort()).toEqual([...route.abilities].sort());
      expect(draws.some(({ ids }) => ids.some((id) => CARDS[id].stage === last))).toBe(true);
    }
  });

  it('上一段带过来的能力只混在第三张里，它的特殊牌也一样', () => {
    const seen = new Set<string>();
    /** 打完或跳过，一直走到这一步为止；途中看一眼每次给的牌。 */
    const pass = (s: Session, until: Session['phase'], look?: () => void) => {
      while (s.phase !== until) {
        if (s.phase === 'battle') win(s);
        else {
          look?.();
          takeReward(s, null);
        }
      }
    };
    for (let seed = 0; seed < 60; seed++) {
      const s = newSession(seed, 'impmon');
      pass(s, 'route');
      enterRoute(s, 'devil');
      pass(s, 'route');
      enterRoute(s, 'matador');
      pass(s, 'camp', () => {
        expect(pools(s).slice(0, 2)).toEqual(['charge', 'charge']);
        if (pools(s)[2] === 'burn') seen.add(s.offers[2]);
      });
    }
    // 直接抽得到的和由起始牌长成的都还拿得到。
    expect([...seen]).toEqual(expect.arrayContaining(['heatwave', 'magma', 'ember']));
  });

  it('同一场连抽两次不重复', () => {
    const s = advance('sakuya', 'route');
    chooseRoute(s, 'sakuya');
    takeReward(s, null);
    win(s);
    expect(s.picks).toBe(2);
    const first = [...s.offers];
    takeReward(s, null);
    expect(s).toMatchObject({ phase: 'reward', picks: 1 });
    expect(s.offers.some((id) => first.includes(id))).toBe(false);
  });

  it('要靠灼烧或符印才有用的牌，牌组里没有来源时不给', () => {
    const lone = offered('sakuya').flatMap(({ ids }) => ids);
    expect(lone).toContain('hellfire');
    expect(lone).toContain('release');
    for (const id of ['detonate', 'amplify', 'devour']) expect(lone).not.toContain(id);
    const lit = offered('sakuya', (s) => (s.deck[0] = 'heatwave')).flatMap(({ ids }) => ids);
    for (const id of ['detonate', 'amplify', 'devour']) expect(lit).toContain(id);
  });
});

describe('特殊牌', () => {
  /** 选好路线，停在第一次奖励上，并指定给哪几张。 */
  const offer = (route: RouteId, ...ids: string[]) => {
    const s = advance(route, 'route');
    s.records[0] = { ...s.records[0], ...FULL };
    chooseRoute(s, route);
    s.offers = ids;
    return s;
  };

  it('牌组里有底牌时，每次奖励有一张特殊牌；没有底牌就抽不到', () => {
    const s = offer('duke');
    expect(sproutsOf(s, 'fireball')).toEqual(['holylight']);
    expect(sproutsOf(s, 'ram')).toEqual(['bash']);
    expect(sproutsOf(s, 'charm')).toEqual([]);
    for (let seed = 0; seed < 40; seed++) {
      const other = newSession(seed, 'guilmon');
      win(other);
      takeReward(other, null);
      win(other);
      other.records[0].precise = 9;
      chooseRoute(other, 'duke');
      // 完全体阶段只有火球长得成，破势还没拿到。
      expect(other.offers.filter((id) => CARDS[id].base)).toEqual(['holylight']);
    }
  });

  it('拿到特殊牌就换掉它的底牌，不用另外挑', () => {
    const s = offer('duke', 'holylight');
    expect(gainOf(s.deck, 'holylight')).toEqual({
      kind: 'grow',
      id: 'holylight',
      from: 'fireball',
    });
    expect(takeReward(s, 'holylight')).toBe(true);
    expect(s.deck).toHaveLength(12);
    expect(s.deck).toContain('holylight');
    expect(s.deck.filter((id) => id === 'fireball')).toHaveLength(1);
    // 已经长出来的不再长第二张，以后抽到的是升级。
    expect(sproutsOf(s, 'fireball')).toEqual([]);
    expect(gainOf(s.deck, 'holylight').kind).toBe('upgrade');
  });

  it('底牌升级过，长成的特殊牌也是升级过的', () => {
    const s = offer('sakuya', 'kagura');
    s.deck[s.deck.indexOf('claw')] = 'roar+';
    expect(takeReward(s, 'kagura')).toBe(true);
    expect(s.deck).toContain('kagura+');
    expect(s.deck.some((id) => id.startsWith('roar'))).toBe(false);
  });

  it('选路线之前，两条路线以后能长成的都算', () => {
    const s = newSession(42, 'guilmon');
    expect(sproutsOf(s, 'fireball')).toEqual(['holylight', 'magma']);
    expect(sproutsOf(s, 'block')).toEqual([]);
  });
});

describe('敌人牌', () => {
  /** 赢下一场，最后一个敌人换成指定的一种，在破绽中击败。 */
  const winDrop = (s: Session, enemy: string) => {
    s.battle!.enemies[0].def = { ...s.battle!.enemies[0].def, id: enemy };
    win(s, true);
  };

  it('掉落后先决定带不带，再选奖励；带上的牌每场开始都在手里', () => {
    const s = newSession(42, 'guilmon');
    winDrop(s, 'kuramon');
    expect(s).toMatchObject({ phase: 'loot', loot: null, drops: ['nibble'], offers: [] });
    expect(takeReward(s, null)).toBe(false);
    expect(takeLoot(s, 'club')).toBe(false);
    expect(takeLoot(s, 'nibble')).toBe(true);
    expect(s).toMatchObject({ phase: 'reward', loot: 'nibble', drops: [] });
    expect(s.deck).toHaveLength(12);
    takeReward(s, null);
    const held = () => s.battle!.hand.filter((card) => card.id === 'nibble').length;
    expect(held()).toBe(1);
    // 用掉的只是这一场的份，下一场还有。
    const { uid } = s.battle!.hand.find((card) => card.id === 'nibble')!;
    s.battle!.enemies[0].hp = 99;
    sessionAct(s, { type: 'play', uid, target: 0 });
    expect(held()).toBe(0);
    win(s);
    chooseRoute(s, 'duke');
    takeReward(s, null);
    expect(held()).toBe(1);
  });

  it('不要就保留原来那张；再掉同一张就升级，升到顶不再给', () => {
    const s = newSession(42, 'renamon');
    winDrop(s, 'bakemon');
    takeLoot(s, 'vanish');
    takeReward(s, null);
    winDrop(s, 'goblimon');
    expect(s.drops).toEqual(['club']);
    takeLoot(s, null);
    expect(s).toMatchObject({ phase: 'route', loot: 'vanish' });
    chooseRoute(s, 'kuzuha');
    takeReward(s, null);
    winDrop(s, 'bakemon');
    expect(s.drops).toEqual(['vanish+']);
    takeLoot(s, 'vanish+');
    while (s.phase === 'reward') takeReward(s, null);
    winDrop(s, 'bakemon');
    expect(s).toMatchObject({ phase: 'reward', loot: 'vanish+' });
  });

  it('没有打出破绽就不掉，通关后也不再问', () => {
    const s = newSession(42, 'guilmon');
    win(s);
    expect(s).toMatchObject({ phase: 'reward', drops: [] });
    const last = advance('duke', 'camp');
    campRest(last);
    winDrop(last, 'ogremon');
    expect(last.phase).toBe('won');
  });
});

describe('进化路线', () => {
  it('前两场的打法决定开放哪条：做满的都开放，都没做满时开放最接近的', () => {
    const s = advance('duke', 'route');
    const [first] = s.records;
    const open = (precise: number, burnCards: number) => {
      s.records = [{ ...first, precise, burnCards }];
      return openRoutes(s);
    };
    const [duke, megidra] = [goalOf('duke').count, goalOf('megidra').count];
    expect(open(0, 0)).toEqual(['duke', 'megidra']);
    expect(open(duke, megidra + 3)).toEqual(['duke', 'megidra']);
    expect(open(duke, megidra - 1)).toEqual(['duke']);
    expect(open(1, megidra - 1)).toEqual(['megidra']);
    expect(chooseRoute(s, 'duke')).toBe(false);
    expect(s.phase).toBe('route');
    expect(chooseRoute(s, 'megidra')).toBe(true);
    takeReward(s, null);
    expect(s.battle).toMatchObject({ route: 'megidra', tier: 2 });
  });

  it('两场的次数加在一起，正在打的这一场也算，满了就不再往上数', () => {
    const { stats } = newSession(42, 'renamon').battle!;
    const past = { ...stats, sealCards: 4, delayCards: 1 };
    expect(growth([past], 'sakuya')).toBe(4);
    expect(growth([past], 'sakuya', { ...stats, sealCards: 1 })).toBe(5);
    expect(growth([past, past], 'sakuya')).toBe(goalOf('sakuya').count);
    expect(growth([past, past], 'kuzuha')).toBe(2);
  });

  it('第二战后先选路线再抽奖励，换入两张核心牌，之后不再改变', () => {
    const s = advance('duke', 'route');
    expect(s.index).toBe(1);
    expect(chooseRoute(s, 'sakuya')).toBe(false);
    expect(chooseRoute(s, 'duke')).toBe(true);
    expect(s.deck).toHaveLength(12);
    for (const id of ROUTES.duke.core!) expect(s.deck).toContain(id);
    expect(s.deck.filter((id) => id === 'claw')).toHaveLength(1);
    expect(s).toMatchObject({ phase: 'reward', index: 1, picks: 1, route: 'duke' });
    takeReward(s, null);
    expect(s).toMatchObject({ phase: 'battle', index: 2, route: 'duke' });
    expect(s.battle).toMatchObject({ route: 'duke', tier: 2 });
    expect(chooseRoute(s, 'megidra')).toBe(false);
  });

  it('起始攻击牌已经换光时，核心牌改为顶替其他起始牌', () => {
    const s = advance('duke', 'route');
    s.deck = s.deck.map((id) => (id === 'claw' ? 'flurry' : id));
    chooseRoute(s, 'duke');
    expect(s.deck).toHaveLength(12);
    expect(s.deck.filter((id) => id === 'flurry')).toHaveLength(3);
    for (const id of ROUTES.duke.core!) expect(s.deck).toContain(id);
  });
});

describe('进化图', () => {
  it('选路线之前亮着平时的样子和成熟期，条件一做满，那条路线也亮', () => {
    const s = newSession(42, 'guilmon');
    expect(openForms(s)).toEqual({ open: ['guilmon', 'growlmon'], now: 'growlmon' });
    // 正在打的这一场也算。
    s.battle!.stats.burnCards = goalOf('megidra').count;
    expect(progress(s, 'megidra')).toBe(goalOf('megidra').count);
    expect(progress(s, 'duke')).toBe(0);
    expect(openForms(s)).toEqual({
      open: ['guilmon', 'growlmon', 'blackwargrowlmon'],
      now: 'growlmon',
    });
  });

  it('前两场打完，亮着的就是能选的那几条', () => {
    const s = advance('sakuya', 'route');
    const [first] = s.records;
    const open = (sealCards: number, delayCards: number) => {
      s.records = [{ ...first, sealCards, delayCards }];
      expect(openForms(s).now).toBeNull();
      return openForms(s).open.slice(2);
    };
    const [sakuya, kuzuha] = [goalOf('sakuya').count, goalOf('kuzuha').count];
    expect(open(sakuya, kuzuha)).toEqual(['taomon', 'doumon']);
    // 都没做满时，最接近的那条开放。
    expect(open(1, kuzuha - 1)).toEqual(['doumon']);
  });

  it('眼下的形态就是进化后的样子，两场之间说的是下一场', () => {
    for (const route of ROUTE_IDS.filter((id) => !ROUTES[id].next)) {
      const partner = partnerOf(route);
      const path = pathTo(route);
      const s = newSession(42, partner);
      /** 上一个画面说的下一场的形态。 */
      let told: string | null = null;
      while (s.phase !== 'won') {
        const { open, now } = openForms(s);
        if (s.phase === 'battle') {
          expect(now).toBe(evolvedForm(partner, s.battle!.route, s.battle!.tier));
          if (told) expect(now).toBe(told);
          win(s);
          told = null;
        } else {
          told = now;
          if (s.phase === 'reward') takeReward(s, null);
          else if (s.phase === 'camp') campRest(s);
          else {
            expect(now).toBeNull();
            s.records[0] = { ...s.records[0], ...FULL };
            expect(chooseRoute(s, path[s.path.length])).toBe(true);
          }
        }
        if (now) expect(open).toContain(now);
      }
      // 到最后，走过的形态全亮。
      expect(openForms(s).open).toEqual([
        ...PARTNERS[partner].forms,
        ...path.flatMap((id) => ROUTES[id].forms),
      ]);
    }
  });

  it('等着挑敌人牌时，说的也是下一场', () => {
    const s = advance('duke', 'reward');
    takeReward(s, null);
    win(s, true);
    expect(s).toMatchObject({ phase: 'loot', index: 1 });
    expect(openForms(s).now).toBeNull();
  });
});

describe('小妖兽的进化网', () => {
  /** 打完第一场，停在第一次选路线上；rushBond 为第一场够快攒到的羁绊。 */
  const first = (rushBond = 0, seed = 42) => {
    const s = newSession(seed, 'impmon');
    win(s);
    s.records[0].rushBond = rushBond;
    return s;
  };

  it('第一战后选第一次，两条都没有条件；第二战后再选一次，看两场的打法', () => {
    const s = first();
    expect(s).toMatchObject({ phase: 'route', index: 0 });
    expect(openRoutes(s)).toEqual(['sorcery', 'devil']);
    expect(chooseRoute(s, 'matador')).toBe(false);
    const deck = [...s.deck].sort();
    expect(chooseRoute(s, 'devil')).toBe(true);
    // 第一次选只决定抽什么，不动牌组。
    expect(s).toMatchObject({ phase: 'reward', index: 0, path: ['devil'] });
    expect([...s.deck].sort()).toEqual(deck);
    takeReward(s, null);
    expect(s.battle).toMatchObject({ route: 'devil', tier: 1 });
    win(s);
    expect(s).toMatchObject({ phase: 'route', index: 1 });
    expect(choices(s)).toEqual(['matador', 'vamdemon']);
    const open = (spent: number, burnCards: number) => {
      s.records[1] = { ...s.records[1], spent, burnCards };
      return openRoutes(s);
    };
    const [matador, vamdemon] = [goalOf('matador').count, goalOf('vamdemon').count];
    expect(open(matador, vamdemon)).toEqual(['matador', 'vamdemon']);
    expect(open(matador - 1, 0)).toEqual(['matador']);
    expect(open(0, vamdemon - 1)).toEqual(['vamdemon']);
    expect(chooseRoute(s, 'vamdemon')).toBe(true);
    expect(s).toMatchObject({ route: 'vamdemon', path: ['devil', 'vamdemon'] });
    for (const id of ROUTES.vamdemon.core!) expect(s.deck).toContain(id);
    // 还剩一张利爪，暗黑之爪才长得出来。
    expect(s.deck.filter((id) => id === 'claw')).toHaveLength(1);
  });

  it('隐藏路线只有第一战够快攒满羁绊才出现，一步到位，之后不再选', () => {
    const { count } = goalOf('blaster');
    expect(openRoutes(first(count - 1))).not.toContain('blaster');
    const s = first(count);
    expect(openRoutes(s)).toEqual(['sorcery', 'devil', 'blaster']);
    expect(chooseRoute(s, 'blaster')).toBe(true);
    takeReward(s, null);
    expect(s.battle).toMatchObject({ route: 'blaster', tier: 1 });
    win(s);
    expect(s).toMatchObject({ phase: 'reward', index: 1 });
  });

  it('从恶魔兽走到斗牛士兽，照旧抽得到灼烧牌；从术士兽来就没有', () => {
    const pools = (from: RouteId) =>
      new Set(
        Array.from({ length: 30 }, (_, seed) => {
          const s = first(0, seed);
          enterRoute(s, from);
          takeReward(s, null);
          win(s);
          enterRoute(s, 'matador');
          return s.offers.map((id) => CARDS[id].pool);
        }).flat(),
      );
    expect([...pools('devil')].sort()).toEqual(['burn', 'charge', 'common']);
    expect([...pools('sorcery')].sort()).toEqual(['charge', 'common']);
  });

  it('变成过恶魔兽，精英战就不会再遇上恶魔兽；首领不变', () => {
    let changed = 0;
    for (let seed = 0; seed < 20; seed++) {
      const [s, other] = [first(0, seed), first(0, seed)];
      if (s.plan[4].includes('devimon')) changed++;
      chooseRoute(s, 'devil');
      chooseRoute(other, 'sorcery');
      expect(s.plan[4]).toEqual(['ogremon']);
      expect(s.plan[5]).toEqual(['beelzebumon']);
      expect(s.plan.slice(0, 4)).toEqual(other.plan.slice(0, 4));
    }
    expect(changed).toBeGreaterThan(0);
  });
});

describe('营地与结算', () => {
  it('首领前进入营地，休息回复更多，特训另外升级一张牌', () => {
    const rest = advance('kuzuha', 'camp');
    expect(rest.index).toBe(GAUNTLET.length - 1);
    const train = structuredClone(rest);
    rest.hp = train.hp = 20;
    expect(campHeal(rest, 'rest')).toBe(28);
    expect(campRest(rest)).toBe(true);
    expect(rest).toMatchObject({ phase: 'battle', hp: 48 });
    expect(campTrain(train, 'fireball')).toBe(false);
    expect(campTrain(train, 'charm')).toBe(true);
    expect(train).toMatchObject({ phase: 'battle', hp: 41 });
    expect(train.deck.filter((id) => id === 'charm+')).toHaveLength(1);
    win(rest);
    expect(rest.phase).toBe('won');
    expect(rest.records).toHaveLength(GAUNTLET.length);
  });

  it('生命归零进入失败结算', () => {
    const s = newSession(42, 'guilmon');
    s.battle!.hp = 1;
    while (s.phase === 'battle') sessionAct(s, { type: 'end' });
    expect(s.phase).toBe('lost');
    expect(s.records[0].won).toBe(false);
  });

  it('存档经过序列化后可以继续', () => {
    const s = newSession(42, 'renamon');
    sessionAct(s, { type: 'end' });
    const restored = JSON.parse(JSON.stringify(s)) as Session;
    const expected = structuredClone(s);
    sessionAct(restored, { type: 'end' });
    sessionAct(expected, { type: 'end' });
    expect(restored).toEqual(expected);
  });
});

describe('整局模拟', () => {
  const config: RunConfig = {
    partner: 'renamon',
    path: ['sakuya'],
    bot: 'lapse',
    builder: 'smart',
  };

  it('同一种子结果可复现', () => {
    expect(simulateRun(42, config)).toEqual(simulateRun(42, config));
  });

  it('不同打法面对相同的阵容，结束时牌组仍是 12 张', () => {
    const a = simulateRun(7961, config);
    const b = simulateRun(7961, { ...config, bot: 'casual', builder: 'random' });
    expect(a.battles[0].enemies).toEqual(b.battles[0].enemies);
    for (const run of [a, b]) {
      expect(run.deck).toHaveLength(12);
      expect(run.deck.every((id) => cardDef(id))).toBe(true);
    }
    expect(PARTNERS.renamon.deck).toHaveLength(12);
  });
});
