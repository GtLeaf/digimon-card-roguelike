import { describe, expect, it } from 'vitest';
import {
  abilitiesOf,
  cardDef,
  CARDS,
  evolvedForm,
  ENEMIES,
  PARTNER_IDS,
  PARTNERS,
  ROUTE_IDS,
  ROUTES,
} from '../src/game/content';
import { BADGE, BADGE_IDS } from '../src/game/badges';
import { EVENTS, eventOf, NEST, THANKS } from '../src/game/events';
import {
  CHAPTER_STOPS,
  CHAPTERS,
  chapterAt,
  drawMap,
  LAST_STOP,
  scaled,
  tierAt,
} from '../src/game/journey';
import type { StopKind } from '../src/game/journey';
import {
  campHeal,
  campRemove,
  campRest,
  campTrain,
  canChoose,
  choices,
  chooseEvent,
  chooseRoute,
  enterRoute,
  gainOf,
  growth,
  leaveEvent,
  newSession,
  OLD_STOPS,
  openForms,
  openRoutes,
  progress,
  rescueOf,
  restHeal,
  sessionAct,
  sproutsOf,
  stopOf,
  stretch,
  takeBadge,
  takeReward,
  travel,
  waysOn,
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
  bloodCards: 99,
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
/** 上路时先挑哪一种；默认走营地和战斗，绕开事件。 */
const ORDER: StopKind[] = ['camp', 'fight', 'elite', 'boss', 'chest', 'event'];
/** 不用选路线的一步：打赢、跳过奖励、休息、上路，遇到事件就走开。 */
function step(s: Session, order = ORDER) {
  if (s.phase === 'battle') win(s);
  else if (s.phase === 'badge') takeBadge(s, s.medals[0]);
  else if (s.phase === 'reward') takeReward(s, null);
  else if (s.phase === 'camp') campRest(s);
  else if (s.phase === 'map') {
    const rank = (col: number) => order.indexOf(s.map[s.index + 1][col].kind);
    travel(s, [...waysOn(s)].sort((a, b) => rank(a) - rank(b))[0]);
  } else if (s.phase === 'event') {
    if (!chooseEvent(s, 1)) chooseEvent(s, 0);
    if (s.event) leaveEvent(s);
  } else throw Error(`停在了 ${s.phase}`);
}
/** 一直走到这一步；一步不走就已经是的，原地不动。 */
function pass(s: Session, until: Session['phase'], look?: () => void) {
  while (s.phase !== until) {
    look?.();
    step(s);
  }
  return s;
}
/** 一路获胜并跳过奖励，直到指定的阶段；路上该选的路线照着选。 */
function advance(route: RouteId, phase: Session['phase']) {
  const path = pathTo(route);
  const s = newSession(42, partnerOf(route));
  while (s.phase !== phase || (phase === 'route' && s.path.length < path.length - 1)) {
    if (s.phase === 'route') enterRoute(s, path[s.path.length]);
    else step(s);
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

  it('新牌加进牌组，旧牌一张不少；也可以什么都不要', () => {
    const s = newSession(42, 'guilmon');
    win(s);
    const [id] = s.offers;
    const before = [...s.deck];
    const skipped = structuredClone(s);
    expect(takeReward(s, 'not-offered')).toBe(false);
    expect(s.phase).toBe('reward');
    expect(takeReward(s, id)).toBe(true);
    expect([...s.deck].sort()).toEqual([...before, id].sort());
    expect(s).toMatchObject({ phase: 'map', index: 0 });
    expect(takeReward(skipped, null)).toBe(true);
    expect(skipped).toMatchObject({ phase: 'map', deck: before });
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
        pass(s, 'route');
        s.records[0] = { ...s.records[0], ...FULL };
        expect(chooseRoute(s, step)).toBe(true);
      }
      change?.(s);
      const seen: { stage: number; ids: string[] }[] = [];
      while (s.phase !== 'won' && s.phase !== 'route') {
        if (s.phase === 'reward') seen.push({ stage: tierAt(s.index + 1), ids: s.offers });
        step(s);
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
    for (let seed = 0; seed < 120; seed++) {
      const s = newSession(seed, 'impmon');
      pass(s, 'route');
      enterRoute(s, 'devil');
      pass(s, 'route');
      enterRoute(s, 'matador');
      pass(s, 'won', () => {
        if (s.phase !== 'reward') return;
        expect(pools(s).slice(0, 2)).toEqual(['charge', 'charge']);
        if (pools(s)[2] !== 'blood') return;
        seen.add(s.offers[2]);
        // 变成别西卜兽以后就不再给。
        expect(tierAt(s.index + 1)).toBe(2);
      });
    }
    // 直接抽得到的和由起始牌长成的都还拿得到。
    expect([...seen]).toEqual(expect.arrayContaining(['torrent', 'clot', 'bloodrite']));
  });

  it('同一场连抽两次不重复', () => {
    const s = advance('sakuya', 'route');
    enterRoute(s, 'sakuya');
    expect(s).toMatchObject({ picks: 2, total: 2 });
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
      pass(other, 'route');
      enterRoute(other, 'duke');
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

  it('没要的长成牌歇一次奖励再来', () => {
    /** 把这一次奖励全部跳过，返回摆出来过的牌。 */
    const skip = (s: Session) => {
      const shown: string[] = [];
      for (let left = s.picks; left > 0; left--) {
        shown.push(...s.offers);
        takeReward(s, null);
      }
      return shown;
    };
    for (let seed = 0; seed < 20; seed++) {
      const s = newSession(seed, 'guilmon');
      pass(s, 'route');
      enterRoute(s, 'duke');
      const times = [0, 1, 2].map(() => {
        pass(s, 'reward');
        return skip(s).filter((id) => id === 'holylight').length;
      });
      // 头一次连抽两次，也只摆一次。
      expect(times).toEqual([1, 0, 1]);
    }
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

  it('掉下的牌摆在奖励的第三张，拿了就在牌组里，再掉一次就升级', () => {
    const s = newSession(42, 'guilmon');
    winDrop(s, 'kuramon');
    expect(s.phase).toBe('reward');
    expect(s.offers).toHaveLength(3);
    expect(s.offers[2]).toBe('nibble');
    expect(s.offers.slice(0, 2).every((id) => CARDS[id].stage === 1)).toBe(true);
    expect(takeReward(s, 'nibble')).toBe(true);
    expect(s.deck).toHaveLength(13);
    pass(s, 'battle');
    const { hand, draw } = s.battle!;
    expect([...hand, ...draw].filter((card) => card.id === 'nibble')).toHaveLength(1);
    winDrop(s, 'kuramon');
    expect(gainOf(s.deck, 'nibble').kind).toBe('upgrade');
    takeReward(s, 'nibble');
    expect(s.deck).toContain('nibble+');
    // 升到顶就不再给。
    pass(s, 'battle');
    winDrop(s, 'kuramon');
    expect(s.drops).toEqual([]);
    expect(s.offers).not.toContain('nibble');
  });

  it('一场掉两张时，能抽两次就一次给一张；没抽到的不留到下一场', () => {
    const s = newSession(42, 'renamon');
    const { enemies } = s.battle!;
    s.battle!.drops = ['goblimon'];
    enemies[0].def = { ...enemies[0].def, id: 'bakemon' };
    win(s, true);
    // 最后打败的先给。
    expect(s.offers[2]).toBe('vanish');
    expect(s.drops).toEqual(['club']);
    s.picks = 2;
    takeReward(s, null);
    expect(s.offers[2]).toBe('club');
    takeReward(s, null);
    expect(s).toMatchObject({ phase: 'map', drops: [] });
  });

  it('没有打出破绽就不掉', () => {
    const s = newSession(42, 'guilmon');
    win(s);
    expect(s).toMatchObject({ phase: 'reward', drops: [] });
    expect(s.offers.some((id) => CARDS[id].pool === 'loot')).toBe(false);
  });
});

describe('进化路线', () => {
  it('第一章的打法决定开放哪条：做满的都开放，都没做满时开放最接近的', () => {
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
    pass(s, 'battle');
    expect(s.battle).toMatchObject({ route: 'megidra', tier: 2 });
  });

  it('每一场的次数加在一起，正在打的这一场也算，满了就不再往上数', () => {
    const { stats } = newSession(42, 'renamon').battle!;
    const past = { ...stats, sealCards: 4, delayCards: 1 };
    expect(growth([past], 'sakuya')).toBe(4);
    expect(growth([past], 'sakuya', { ...stats, sealCards: 1 })).toBe(5);
    expect(growth(Array(9).fill(past), 'sakuya')).toBe(goalOf('sakuya').count);
    expect(growth([past, past], 'kuzuha')).toBe(2);
  });

  it('打败第一章的首领后先选路线再抽奖励，换入两张核心牌，之后不再改变', () => {
    const s = advance('duke', 'route');
    expect(s.index).toBe(CHAPTER_STOPS - 1);
    expect(stopOf(s).kind).toBe('boss');
    expect(chooseRoute(s, 'sakuya')).toBe(false);
    s.records[0] = { ...s.records[0], ...FULL };
    expect(chooseRoute(s, 'duke')).toBe(true);
    expect(s.deck).toHaveLength(12);
    for (const id of ROUTES.duke.core!) expect(s.deck).toContain(id);
    expect(s.deck.filter((id) => id === 'claw')).toHaveLength(1);
    expect(s).toMatchObject({ phase: 'reward', index: 6, picks: 2, route: 'duke' });
    pass(s, 'battle');
    expect(s).toMatchObject({ phase: 'battle', index: 7, route: 'duke' });
    expect(s.battle).toMatchObject({ route: 'duke', tier: 2 });
    expect(chooseRoute(s, 'megidra')).toBe(false);
  });

  it('核心牌不会换掉还能长成别的牌的最后一张利爪', () => {
    const enter = (route: RouteId, claws: number) => {
      const s = newSession(3, 'impmon');
      pass(s, 'route');
      enterRoute(s, 'sorcery');
      s.deck = [...s.deck.filter((id) => id !== 'claw'), ...Array(claws).fill('claw')];
      const size = s.deck.length;
      enterRoute(s, route);
      return { claws: s.deck.filter((id) => id === 'claw').length, added: s.deck.length - size };
    };
    expect(enter('matador', 3)).toEqual({ claws: 1, added: 0 });
    expect(enter('matador', 1)).toEqual({ claws: 1, added: 2 });
    // 幻影兽停在完全体，利爪长不成暗黑之爪，不用留。
    expect(enter('phantom', 1)).toEqual({ claws: 0, added: 1 });
  });

  it('利爪已经移除光时，核心牌直接加进牌组', () => {
    const s = advance('duke', 'route');
    s.deck = s.deck.filter((id) => id !== 'claw');
    const before = [...s.deck];
    enterRoute(s, 'duke');
    expect(s.deck).toHaveLength(before.length + 2);
    expect(s.deck).toEqual(expect.arrayContaining(before));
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

  it('第一章打完，亮着的就是能选的那几条', () => {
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
          if (s.phase === 'route') {
            expect(now).toBeNull();
            s.records[0] = { ...s.records[0], ...FULL };
            expect(chooseRoute(s, path[s.path.length])).toBe(true);
          } else step(s);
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
});

describe('小妖兽的进化网', () => {
  /** 打完第一场，停在第一次选路线上；rushBond 为第一场够快攒到的羁绊。 */
  const first = (rushBond = 0, seed = 42) => {
    const s = newSession(seed, 'impmon');
    win(s);
    s.records[0].rushBond = rushBond;
    return s;
  };

  it('第一战后选第一次，两条都没有条件；打败首领后再选一次，看第一章的打法', () => {
    const s = first();
    expect(s).toMatchObject({ phase: 'route', index: 0 });
    expect(openRoutes(s)).toEqual(['sorcery', 'devil']);
    expect(chooseRoute(s, 'matador')).toBe(false);
    const deck = [...s.deck].sort();
    expect(chooseRoute(s, 'devil')).toBe(true);
    expect(s).toMatchObject({ phase: 'reward', index: 0, path: ['devil'] });
    // 火球换成獠牙，别的牌不动。
    expect(deck).toContain('fireball');
    expect([...s.deck].sort()).toEqual(deck.map((id) => (id === 'fireball' ? 'fang' : id)).sort());
    pass(s, 'battle');
    expect(s.battle).toMatchObject({ route: 'devil', tier: 1 });
    pass(s, 'route');
    expect(s).toMatchObject({ phase: 'route', index: 6 });
    expect(choices(s)).toEqual(['matador', 'vamdemon']);
    const open = (spent: number, bloodCards: number) => {
      s.records = [{ ...s.records[0], spent, bloodCards }];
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
    pass(s, 'battle');
    expect(s.battle).toMatchObject({ route: 'blaster', tier: 1 });
    while (s.index < CHAPTER_STOPS) step(s);
    expect(s.path).toEqual(['blaster']);
  });

  it('从恶魔兽走到斗牛士兽，照旧抽得到吸血牌；从术士兽来就没有', () => {
    const pools = (from: RouteId) =>
      new Set(
        Array.from({ length: 30 }, (_, seed) => {
          const s = first(0, seed);
          enterRoute(s, from);
          pass(s, 'route');
          enterRoute(s, 'matador');
          return s.offers.map((id) => CARDS[id].pool);
        }).flat(),
      );
    expect([...pools('devil')].sort()).toEqual(['blood', 'charge', 'common']);
    expect([...pools('sorcery')].sort()).toEqual(['charge', 'common']);
  });

  it('变成过恶魔兽，后面就不会再遇上恶魔兽；别的敌人不变', () => {
    let changed = 0;
    for (let seed = 0; seed < 20; seed++) {
      const [s, other] = [first(0, seed), first(0, seed)];
      chooseRoute(s, 'devil');
      chooseRoute(other, 'sorcery');
      other.map.flat().forEach((stop, i) => {
        const now = s.map.flat()[i];
        expect(now.foes).not.toContain('devimon');
        if (stop.foes.includes('devimon')) changed++;
        else expect(now).toEqual(stop);
      });
    }
    expect(changed).toBeGreaterThan(0);
  });
});

describe('地图', () => {
  const maps = Array.from({ length: 60 }, (_, seed) => newSession(seed, 'guilmon').map);

  it('三章各六站加一个首领，每章第一站是战斗，之后五站分三条道', () => {
    for (const map of maps) {
      expect(map).toHaveLength(LAST_STOP + 1);
      map.forEach((row, i) => {
        const at = i % CHAPTER_STOPS;
        const kinds = row.map(({ kind }) => kind);
        if (at === 0) expect(kinds).toEqual(['fight']);
        else if (at === CHAPTER_STOPS - 1) expect(kinds).toEqual(['boss']);
        else expect(kinds).toHaveLength(3);
        for (const { kind, foes } of row) {
          expect(foes.length > 0).toBe(!['camp', 'chest'].includes(kind));
          for (const id of foes) expect(ENEMIES).toHaveProperty(id);
        }
      });
      expect(map[LAST_STOP][0].foes).toEqual(['beelzebumon']);
    }
  });

  it('每一处都走得到，也都有路可走；同一章里不会连着遇上同一组', () => {
    for (const map of maps) {
      map.slice(0, -1).forEach((row, i) => {
        const reach = new Set(row.flatMap(({ links }) => links));
        expect([...reach].sort()).toEqual(map[i + 1].map((_, col) => col));
        for (const { links } of row) expect(links.length).toBeGreaterThan(0);
        // 三条道之间只有一处能换，画出来的线不会交叉。
        if (row.length === 3 && map[i + 1].length === 3) {
          expect(row.flatMap(({ links }) => links)).toHaveLength(4);
          row.forEach(({ links }, col) => expect(links).toContain(col));
        }
      });
      for (let i = 0; i < map.length; i += CHAPTER_STOPS) {
        const rows = map.slice(i, i + CHAPTER_STOPS).flat();
        for (const kind of ['fight', 'elite'] as const) {
          const groups = rows
            .slice(1)
            .filter((stop) => stop.kind === kind)
            .map(({ foes }) => foes.join());
          expect(new Set(groups).size).toBe(groups.length);
        }
        // 每条道都有一处会遇上库拉蒙。
        expect(rows.filter(({ nest }) => nest).map(({ kind }) => kind)).toEqual(
          Array(3).fill('event'),
        );
        for (const kind of ['chest', 'elite'])
          expect(rows.filter((stop) => stop.kind === kind)).toHaveLength(1);
      }
    }
  });

  it('宝箱和精英只能要一样：拿了宝箱的，这一章走不到精英那里', () => {
    for (const map of maps)
      map.forEach((row, i) =>
        row.forEach((stop, col) => {
          if (stop.kind !== 'chest') return;
          let reach = [col];
          for (let r = i; map[r][0].kind !== 'boss'; r++) {
            expect(reach.map((c) => map[r][c].kind)).not.toContain('elite');
            reach = [...new Set(reach.flatMap((c) => map[r][c].links))];
          }
        }),
      );
  });

  it('打开宝箱二选一拿一枚徽章，不用打，也没有奖励牌', () => {
    const s = newSession(42, 'guilmon');
    const toChest: StopKind[] = ['chest', 'event', 'fight', 'camp', 'elite', 'boss'];
    const row = s.map.findIndex((stops) => stops.some(({ kind }) => kind === 'chest'));
    const col = s.map[row].findIndex(({ kind }) => kind === 'chest');
    s.map.slice(0, row).forEach((stops) => stops.forEach((stop) => (stop.links = [col])));
    while (stopOf(s).kind !== 'chest') step(s, toChest);
    expect(s).toMatchObject({ phase: 'badge', index: row });
    expect(s.medals).toHaveLength(2);
    const [medal] = s.medals;
    const { deck, hp, records } = structuredClone(s);
    expect(takeBadge(s, medal)).toBe(true);
    expect(s).toMatchObject({ phase: 'map', badges: [medal], medals: [], deck, hp, records });
  });

  it('旧地图上没走完的一局搬到新地图上，站着的地方和后面的路都接得上', () => {
    for (let index = 0; index < OLD_STOPS; index++) {
      const s = newSession(index + 3, 'guilmon');
      const kinds: StopKind[] = ['fight', 'event', 'elite', 'camp', 'boss'];
      // 照旧版的样子：每章五站，中间三站各两处。
      const old = {
        ...s,
        index,
        col: 0,
        phase: 'map' as const,
        battle: null,
        map: Array.from({ length: OLD_STOPS }, (_, i) => [
          { kind: kinds[i % 5], foes: ['goblimon'], links: [0] },
        ]),
        records: [
          {
            ...s.battle!.stats,
            index,
            kind: kinds[index % 5],
            enemies: [],
            won: true,
            hpBefore: 1,
          },
        ],
      };
      const now = stretch(old);
      expect(now.map).toHaveLength(LAST_STOP + 1);
      expect(chapterAt(now.index)).toBe(Math.floor(index / 5));
      expect(stopOf(now)).toMatchObject({ kind: kinds[index % 5], foes: ['goblimon'] });
      expect(now.records[0].index).toBe(now.index);
      if (now.index < LAST_STOP) expect(travel(now, waysOn(now)[0])).toBe(true);
    }
  });

  it('地图由种子决定，和搭档、打法无关', () => {
    expect(newSession(7, 'renamon').map).toEqual(newSession(7, 'guilmon').map);
    expect(new Set(maps.map((map) => JSON.stringify(map))).size).toBeGreaterThan(50);
    expect(drawMap(() => 0)).toHaveLength(LAST_STOP + 1);
  });

  it('只能走连着的路，一次一站；不在地图上时哪也去不了', () => {
    const s = newSession(42, 'guilmon');
    expect(waysOn(s)).toEqual([]);
    expect(travel(s, 0)).toBe(false);
    pass(s, 'map');
    s.map[0][0].links = [1];
    expect(travel(s, 0)).toBe(false);
    expect(travel(s, 1)).toBe(true);
    expect(s).toMatchObject({ index: 1, col: 1 });
  });

  it('每章有两只精英，各有各的规矩，都单独出场', () => {
    const elites = CHAPTERS.flatMap((chapter) => chapter.elites);
    expect(elites.every((foes) => foes.length === 1)).toBe(true);
    const rules = elites.map(([id]) => ENEMIES[id].rule);
    expect(new Set(rules).size).toBe(6);
    expect(elites.every(([id]) => ENEMIES[id].trait)).toBe(true);
    // 规矩只属于精英。
    expect(Object.values(ENEMIES).filter((def) => def.rule)).toHaveLength(6);
  });

  it('敌人按所在的章和种类调整强弱，编号不变', () => {
    const { fight } = CHAPTERS[2].scale;
    const def = scaled(ENEMIES.goblimon, fight);
    expect(def).toMatchObject({ id: 'goblimon', hp: Math.round(ENEMIES.goblimon.hp * fight.hp) });
    const hits = (enemy: typeof def) => enemy.pattern.flat().map((action) => action.damage ?? 0);
    expect(Math.max(...hits(def))).toBeGreaterThan(Math.max(...hits(ENEMIES.goblimon)));
  });

  it('打败一章的首领回复一半生命，上路时才补上，不会超过上限', () => {
    const s = newSession(42, 'renamon');
    pass(s, 'route');
    s.hp = 10;
    enterRoute(s, 'sakuya');
    expect(restHeal(s)).toBe(35);
    pass(s, 'map');
    expect(s.hp).toBe(45);
    // 平常的一站不回复。
    pass(s, 'reward');
    expect(restHeal(s)).toBe(0);
  });
});

describe('事件', () => {
  /** 停在一处事件上，换成指定的那个。 */
  const at = (id: string, more = {}) => {
    const s = newSession(42, 'guilmon');
    while (s.phase !== 'event') step(s, ['event', 'camp', 'fight', 'elite', 'boss']);
    s.hp = 40;
    s.event = { id, said: null, ...more };
    return s;
  };

  it('走进事件会遇到一件没遇过的事，同一局不重复', () => {
    for (let seed = 0; seed < 30; seed++) {
      const s = newSession(seed, 'guilmon');
      while (s.phase !== 'won') {
        if (s.phase === 'route') enterRoute(s, choices(s)[0]);
        else step(s, ['event', 'camp', 'fight', 'elite', 'boss']);
      }
      expect(s.met.length).toBeGreaterThanOrEqual(3);
      expect(new Set(s.met).size).toBe(s.met.length);
    }
  });

  it('每次都帮了库拉蒙，它才一章一章长大；错过一次就不再出现', () => {
    /** 帮不帮由 help 决定，返回一路遇到的事件。 */
    const walk = (seed: number, help: (chapter: number) => boolean) => {
      const s = newSession(seed, 'guilmon');
      while (s.phase !== 'won') {
        if (s.phase === 'route') enterRoute(s, choices(s)[0]);
        else if (s.phase === 'map') {
          const nest = waysOn(s).find((col) => s.map[s.index + 1][col].nest);
          if (nest === undefined) step(s);
          else travel(s, nest);
        } else if (
          s.phase === 'event' &&
          NEST.some(({ id }) => id === s.event!.id) &&
          help(chapterAt(s.index))
        ) {
          s.hp = s.maxHp;
          const feed = eventOf(s.event!.id).options[0].pick ? s.deck[0] : undefined;
          expect(chooseEvent(s, 0, feed)).toBe(true);
          leaveEvent(s);
        } else step(s);
      }
      return s;
    };
    const line = NEST.map(({ id }) => id);
    const grown = (s: Session) => s.met.filter((id) => line.includes(id));
    // 第二排的那一处不一定连得上，挑一个三处都走得到的种子。
    const seed = Array.from({ length: 40 }, (_, i) => i).find(
      (i) => grown(walk(i, () => true)).length === 3,
    )!;
    expect(grown(walk(seed, () => true))).toEqual(line);
    expect(walk(seed, () => true).helped).toBe(3);
    expect(grown(walk(seed, (chapter) => chapter === 0))).toEqual(line.slice(0, 2));
    expect(grown(walk(seed, () => false))).toEqual(line.slice(0, 1));
  });

  it('按钮上写的生命照扣，会倒下的不能选', () => {
    const s = at('kuramon');
    const [help] = eventOf('kuramon').options;
    expect(chooseEvent(s, 0)).toBe(true);
    expect(s).toMatchObject({ hp: 32, helped: 1, phase: 'event', event: { said: 0 } });
    expect(chooseEvent(s, 1)).toBe(false);
    expect(leaveEvent(s)).toBe(true);
    expect(s).toMatchObject({ phase: 'map', event: null });
    const weak = at('kuramon');
    weak.hp = 8;
    expect(canChoose(weak, help)).toBe(false);
    expect(chooseEvent(weak, 0)).toBe(false);
    expect(chooseEvent(weak, 1)).toBe(true);
    expect(weak).toMatchObject({ phase: 'map', hp: 8, helped: 0 });
  });

  it('升级要指定牌组里还没升级的一张', () => {
    const s = at('terminal');
    expect(chooseEvent(s, 0)).toBe(false);
    expect(chooseEvent(s, 0, 'charm')).toBe(false);
    expect(s.hp).toBe(40);
    expect(chooseEvent(s, 0, 'claw')).toBe(true);
    expect(s).toMatchObject({ phase: 'map', hp: 34 });
    expect(s.deck.filter((id) => id === 'claw+')).toHaveLength(1);
  });

  it('回收站拿走指定的一张', () => {
    const s = at('bin');
    expect(chooseEvent(s, 0)).toBe(false);
    expect(chooseEvent(s, 0, 'roar')).toBe(false);
    expect(s).toMatchObject({ phase: 'event', hp: 40 });
    expect(chooseEvent(s, 0, 'claw')).toBe(true);
    expect(s).toMatchObject({ phase: 'map', hp: 34 });
    expect(s.deck).toHaveLength(11);
    expect(s.deck.filter((id) => id === 'claw')).toHaveLength(2);
  });

  it('交换拿到升级过的一张，张数不变', () => {
    const s = at('trader', { gift: 'heatwave+' });
    expect(chooseEvent(s, 0, 'charm')).toBe(false);
    expect(chooseEvent(s, 0, 'claw')).toBe(true);
    expect(s.deck).toHaveLength(12);
    expect(s.deck).toContain('heatwave+');
    expect(s.phase).toBe('map');
  });

  it('叫醒的家伙按精英算，打赢多抽一次；帮忙得到的牌当场就抽', () => {
    const s = at('nap');
    expect(chooseEvent(s, 0)).toBe(true);
    expect(s.phase).toBe('battle');
    expect(s.battle!.enemies.map((enemy) => enemy.def.id)).toEqual(stopOf(s).foes);
    win(s);
    expect(s).toMatchObject({ phase: 'reward', picks: 3 });
    expect(s.records.at(-1)).toMatchObject({ kind: 'elite', won: true });
  });

  it('带上大耳兽，牌组多一张动不了的牌；再打赢两场它就到家，留下一张升级过的牌', () => {
    const s = at('lost', { gift: 'terrier' });
    const size = s.deck.length;
    chooseEvent(s, 0);
    expect(s.deck).toHaveLength(size + 1);
    leaveEvent(s);
    for (const act of [campRemove, campTrain]) {
      const camp = { ...structuredClone(s), phase: 'camp' as const };
      expect(act(camp, 'terrier')).toBe(false);
    }
    let wins = 0;
    while (s.deck.includes('terrier')) {
      if (s.phase === 'route') enterRoute(s, choices(s)[0]);
      else {
        if (s.phase === 'battle') wins++;
        step(s);
      }
    }
    expect(wins).toBe(2);
    expect(s).toMatchObject({ phase: 'event', event: { id: 'home', said: null }, ahead: [] });
    const { gift } = s.event!;
    expect(gift).toMatch(/\+$/);
    expect(s.deck).not.toContain(gift);
    expect(chooseEvent(s, 0)).toBe(true);
    expect(s.phase).toBe('map');
    expect(s.deck).toContain(gift);
  });

  it('大耳兽只在来得及送到家的两章里出现', () => {
    for (let seed = 0; seed < 60; seed++) {
      const s = newSession(seed, 'renamon');
      while (s.phase !== 'won') {
        if (s.phase === 'event' && s.event!.id === 'lost')
          expect(chapterAt(s.index)).toBeLessThan(2);
        if (s.phase === 'route') enterRoute(s, choices(s)[0]);
        else step(s, ['event', 'camp', 'fight', 'elite', 'boss']);
      }
    }
  });

  it('救齿轮兽按平常的战斗算；赶得上才有人道谢，赶不上只有平常的奖励', () => {
    const fight = (round: number) => {
      const s = at('gears');
      s.met.push('gears');
      expect(chooseEvent(s, 0)).toBe(true);
      expect(rescueOf(s)).toEqual({ id: 'hagurumon', rounds: 4 });
      s.battle!.stats.rounds = round;
      win(s);
      expect(s).toMatchObject({ phase: 'reward', picks: 1 });
      expect(rescueOf(s)).toBeNull();
      takeReward(s, null);
      return s;
    };
    const saved = fight(4);
    expect(saved).toMatchObject({ phase: 'event', event: { id: 'saved', gift: 'windup+' } });
    chooseEvent(saved, 0);
    expect(saved.phase).toBe('map');
    expect(saved.deck).toContain('windup+');
    expect(fight(5)).toMatchObject({ phase: 'map', ahead: [], event: null });
  });

  it('喂给库拉蒙的牌，守住蛹以后能拿回来，而且升级过', () => {
    const s = at('keramon');
    s.deck.push('terrier');
    expect(chooseEvent(s, 0)).toBe(false);
    expect(chooseEvent(s, 0, 'terrier')).toBe(false);
    expect(chooseEvent(s, 0, 'charm')).toBe(false);
    const size = s.deck.length;
    expect(chooseEvent(s, 0, 'fireball')).toBe(true);
    expect(s).toMatchObject({ fed: 'fireball', helped: 1, maxHp: 78, event: { said: 0 } });
    expect(s.deck).toHaveLength(size - 1);
    s.event = { id: 'chrysalimon', said: null };
    chooseEvent(s, 0);
    expect(s).toMatchObject({ phase: 'battle', helped: 2 });
    win(s);
    expect(s).toMatchObject({ phase: 'reward', picks: 3 });
    while (s.phase === 'reward') takeReward(s, null);
    expect(s).toMatchObject({ phase: 'event', event: { id: 'hatch', gift: 'fireball+' } });
    const other = structuredClone(s);
    chooseEvent(s, 0);
    expect(s.deck).toContain('fireball+');
    expect(s.phase).toBe('map');
    chooseEvent(other, 1);
    expect(other).toMatchObject({ phase: 'reward', picks: 1 });
    takeReward(other, null);
    expect(other.phase).toBe('map');
  });

  it('每个事件都有一条不用付代价的路', () => {
    for (const { options } of [...NEST, ...EVENTS, ...THANKS])
      expect(options.some(({ hp = 0, fight, pick }) => hp >= 0 && !fight && !pick)).toBe(true);
  });
});

describe('营地与结算', () => {
  it('营地里休息回复更多，特训另外升级一张牌', () => {
    const rest = advance('kuzuha', 'camp');
    const train = structuredClone(rest);
    rest.hp = train.hp = 20;
    expect(campHeal(rest, 'rest')).toBe(28);
    expect(campRest(rest)).toBe(true);
    expect(rest).toMatchObject({ phase: 'map', hp: 48 });
    expect(campTrain(train, 'fireball')).toBe(false);
    expect(campTrain(train, 'charm')).toBe(true);
    expect(train).toMatchObject({ phase: 'map', hp: 41 });
    expect(train.deck.filter((id) => id === 'charm+')).toHaveLength(1);
  });

  it('移除拿走一张牌，回复和特训一样多', () => {
    const s = advance('kuzuha', 'camp');
    s.hp = 20;
    expect(campRemove(s, 'fireball')).toBe(false);
    expect(campRemove(s, 'claw')).toBe(true);
    expect(s).toMatchObject({ phase: 'map', hp: 41 });
    expect(s.deck).toHaveLength(11);
    expect(campRemove(s, 'claw')).toBe(false);
  });

  it('打败最后的首领就通关，没有奖励', () => {
    const s = advance('kuzuha', 'won');
    expect(s).toMatchObject({ index: LAST_STOP, picks: 0 });
    expect(s.records.filter(({ kind }) => kind === 'boss')).toHaveLength(3);
    expect(s.records.every(({ won }) => won)).toBe(true);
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

  it('不同打法面对相同的阵容，拿过的牌都留在牌组里', () => {
    const a = simulateRun(7961, config);
    const b = simulateRun(7961, { ...config, bot: 'casual', builder: 'random' });
    expect(a.battles[0].enemies).toEqual(b.battles[0].enemies);
    for (const run of [a, b]) {
      expect(run.deck.length).toBeGreaterThan(12);
      expect(run.deck.every((id) => cardDef(id))).toBe(true);
    }
    expect(PARTNERS.renamon.deck).toHaveLength(12);
  });
});

describe('徽章', () => {
  /** 每一站都连到有精英的那条道上。 */
  const toElite = (s: Session) => {
    s.map.forEach((row, i) => {
      const chapter = s.map.slice(chapterAt(i) * CHAPTER_STOPS, (chapterAt(i) + 1) * CHAPTER_STOPS);
      const lane = chapter.flat().findIndex(({ kind }) => kind === 'elite');
      // 第一站只有一处，之后每排三处。
      const col = (lane - 1) % 3;
      if (s.map[i + 1]?.length === 3) row.forEach((stop) => (stop.links = [col]));
    });
    return s;
  };
  /** 走到打赢第一只精英、正要选徽章的时候。 */
  const won = (seed = 42) =>
    (function go(s: Session) {
      while (s.phase !== 'badge') {
        if (s.phase === 'route') enterRoute(s, openRoutes(s)[0]);
        else step(s, ['elite', 'camp', 'fight', 'boss', 'event', 'chest']);
      }
      return s;
    })(toElite(newSession(seed, 'guilmon')));

  it('打赢精英先从两枚里选一枚，再抽一次牌；选过的不会再摆出来', () => {
    const s = won();
    expect(stopOf(s).kind).toBe('elite');
    expect(new Set(s.medals).size).toBe(2);
    expect(takeReward(s, null)).toBe(false);
    const other = BADGE_IDS.find((id) => !s.medals.includes(id))!;
    expect(takeBadge(s, other)).toBe(false);
    const first = s.medals[0];
    expect(takeBadge(s, first)).toBe(true);
    expect(s).toMatchObject({ phase: 'reward', badges: [first], medals: [], picks: 1 });
    pass(s, 'route');
    enterRoute(s, openRoutes(s)[0]);
    while (s.phase !== 'badge') step(s);
    expect(s.medals).not.toContain(first);
  });

  it('带着的徽章跟进下一场；爱心在打赢后回复，希望用过就不再有', () => {
    const s = newSession(42, 'guilmon');
    s.badges = ['love', 'hope', 'friendship'];
    s.hp = s.battle!.hp = 40;
    s.battle!.hope = true;
    win(s);
    expect(s.hp).toBe(40 + BADGE.love);
    pass(s, 'battle');
    expect(s.battle).toMatchObject({ badges: s.badges, hope: true });
    s.battle!.hope = false;
    win(s);
    expect(s.hope).toBe(false);
    pass(s, 'battle');
    expect(s.battle!.hope).toBe(false);
  });
});
