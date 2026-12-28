import { describe, expect, it } from 'vitest';
import { cardDef, CARDS, GAUNTLET, PARTNERS, ROUTES } from '../src/game/content';
import {
  campHeal,
  campRest,
  campTrain,
  chooseRoute,
  growth,
  newSession,
  openRoutes,
  sessionAct,
  takeLoot,
  takeReward,
} from '../src/game/session';
import type { Session } from '../src/game/session';
import type { PartnerId, RouteId } from '../src/game/types';
import { simulateRun } from '../src/sim/run';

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
function advance(partner: PartnerId, route: RouteId, phase: Session['phase']) {
  const s = newSession(42, partner);
  while (s.phase !== phase) {
    if (s.phase === 'battle') win(s);
    else if (s.phase === 'reward') takeReward(s, null);
    else if (s.phase === 'route') chooseRoute(s, route);
    else if (s.phase === 'camp') campRest(s);
    else throw Error(`到不了 ${phase}`);
  }
  return s;
}
const pools = (s: Session) => s.offers.map((id) => CARDS[id].pool);

describe('奖励', () => {
  it('胜利后带走至多 3 点羁绊；选定路线前只给通用牌', () => {
    const s = newSession(42, 'guilmon');
    s.battle!.bond = 8;
    win(s);
    expect(s).toMatchObject({ phase: 'reward', bond: 3, picks: 1 });
    expect(pools(s)).toEqual(['common', 'common', 'common']);
    expect(new Set(s.offers).size).toBe(3);
  });

  it('新牌必须换掉一张旧牌，牌组保持 12 张', () => {
    const s = newSession(42, 'guilmon');
    win(s);
    const [id] = s.offers;
    expect(takeReward(s, 'not-offered', 'claw')).toBe(false);
    expect(takeReward(s, id)).toBe(false);
    expect(takeReward(s, id, 'leaf')).toBe(false);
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

  it('选定路线后每次给两张路线牌和一张通用牌，连抽两次不重复', () => {
    const s = advance('renamon', 'sakuya', 'route');
    chooseRoute(s, 'sakuya');
    win(s);
    expect(s.picks).toBe(2);
    expect(pools(s)).toEqual(['sakuya', 'sakuya', 'common']);
    const first = [...s.offers];
    takeReward(s, null);
    expect(s).toMatchObject({ phase: 'reward', picks: 1 });
    expect(pools(s)).toEqual(['sakuya', 'sakuya', 'common']);
    expect(s.offers.some((id) => first.includes(id))).toBe(false);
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
    takeReward(s, null);
    chooseRoute(s, 'duke');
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
    expect(s).toMatchObject({ phase: 'reward', loot: 'vanish' });
    takeReward(s, null);
    chooseRoute(s, 'kuzuha');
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
    const last = advance('guilmon', 'duke', 'camp');
    campRest(last);
    winDrop(last, 'ogremon');
    expect(last.phase).toBe('won');
  });
});

describe('进化路线', () => {
  it('前两场的打法决定开放哪条：做满的都开放，都没做满时开放最接近的', () => {
    const s = advance('guilmon', 'duke', 'route');
    const [first] = s.records;
    const open = (precise: number, burnCards: number) => {
      s.records = [{ ...first, precise, burnCards }];
      return openRoutes(s);
    };
    const { duke, megidra } = ROUTES;
    expect(open(0, 0)).toEqual(['duke', 'megidra']);
    expect(open(duke.goal.count, megidra.goal.count + 3)).toEqual(['duke', 'megidra']);
    expect(open(duke.goal.count, megidra.goal.count - 1)).toEqual(['duke']);
    expect(open(1, megidra.goal.count - 1)).toEqual(['megidra']);
    expect(chooseRoute(s, 'duke')).toBe(false);
    expect(s.phase).toBe('route');
    expect(chooseRoute(s, 'megidra')).toBe(true);
    expect(s.battle).toMatchObject({ route: 'megidra', tier: 2 });
  });

  it('两场的次数加在一起，正在打的这一场也算，满了就不再往上数', () => {
    const { stats } = newSession(42, 'renamon').battle!;
    const past = { ...stats, sealCards: 4, delayCards: 1 };
    expect(growth([past], 'sakuya')).toBe(4);
    expect(growth([past], 'sakuya', { ...stats, sealCards: 1 })).toBe(5);
    expect(growth([past, past], 'sakuya')).toBe(ROUTES.sakuya.goal.count);
    expect(growth([past, past], 'kuzuha')).toBe(2);
  });

  it('第二战后选择，换入两张核心牌，之后不再改变', () => {
    const s = advance('guilmon', 'duke', 'route');
    expect(s.index).toBe(1);
    expect(chooseRoute(s, 'sakuya')).toBe(false);
    expect(chooseRoute(s, 'duke')).toBe(true);
    expect(s.deck).toHaveLength(12);
    for (const id of ROUTES.duke.core) expect(s.deck).toContain(id);
    expect(s.deck.filter((id) => id === 'claw')).toHaveLength(1);
    expect(s).toMatchObject({ phase: 'battle', index: 2, route: 'duke' });
    expect(s.battle).toMatchObject({ route: 'duke', tier: 2 });
    expect(chooseRoute(s, 'megidra')).toBe(false);
  });

  it('起始攻击牌已经换光时，核心牌改为顶替其他起始牌', () => {
    const s = advance('guilmon', 'duke', 'route');
    s.deck = s.deck.map((id) => (id === 'claw' ? 'flurry' : id));
    chooseRoute(s, 'duke');
    expect(s.deck).toHaveLength(12);
    expect(s.deck.filter((id) => id === 'flurry')).toHaveLength(3);
    for (const id of ROUTES.duke.core) expect(s.deck).toContain(id);
  });
});

describe('营地与结算', () => {
  it('首领前进入营地，休息回复更多，特训另外升级一张牌', () => {
    const rest = advance('renamon', 'kuzuha', 'camp');
    expect(rest.index).toBe(GAUNTLET.length - 1);
    const train = structuredClone(rest);
    rest.hp = train.hp = 20;
    expect(campHeal(rest, 'rest')).toBe(28);
    expect(campRest(rest)).toBe(true);
    expect(rest).toMatchObject({ phase: 'battle', hp: 48 });
    expect(campTrain(train, 'claw')).toBe(false);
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
  const config = { partner: 'renamon', route: 'sakuya', bot: 'lapse', builder: 'smart' } as const;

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
