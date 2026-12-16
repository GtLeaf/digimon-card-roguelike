import { describe, expect, it } from 'vitest';
import {
  applyAction,
  canEvolve,
  impactRate,
  legalActions,
  startBattle,
  upkeep,
} from '../src/game/battle';
import type { BattleSetup } from '../src/game/battle';
import { greedy, makePlanner } from '../src/sim/bots';
import { simulateRun } from '../src/sim/run';
import {
  campRest,
  campTrim,
  newSession,
  restAmount,
  rewardOffers,
  sessionAct,
  takeReward,
} from '../src/game/session';
import type { Session } from '../src/game/session';
import type { EnemyActionDef, EnemyDef } from '../src/game/types';

const foe = (actions: EnemyActionDef[], over: Partial<EnemyDef> = {}): EnemyDef => ({
  id: 'dummy',
  name: '木桩',
  attribute: 'Vi',
  hp: 100,
  poise: 10,
  pattern: [actions],
  ...over,
});
const hit = (at: number, damage: number, over: Partial<EnemyActionDef> = {}): EnemyActionDef => ({
  at,
  name: '攻击',
  damage,
  ...over,
});
/** 开一场手牌固定的战斗；回合开始已获得 1 点羁绊。 */
function setup(enemies: EnemyDef[], hand: string[], over: Partial<BattleSetup> = {}) {
  const b = startBattle({
    seed: 1,
    deck: Array.from({ length: 10 }, () => 'claw'),
    enemies,
    hp: 80,
    maxHp: 80,
    ...over,
  });
  b.hand = hand.map((id, index) => ({ uid: 100 + index, id }));
  return b;
}
type TestBattle = ReturnType<typeof setup>;
const play = (b: TestBattle, index: number, target = 0) =>
  applyAction(b, { type: 'play', uid: 100 + index, target });
const end = (b: TestBattle) => applyAction(b, { type: 'end' });

describe('时间轴', () => {
  it('牌在落点结算，途经时刻的敌方行动先结算，同一时刻牌先结算', () => {
    const b = setup([foe([hit(1, 4), hit(2, 6)], { hp: 11 })], ['rock']);
    expect(play(b, 0)).toBe(true);
    // 时刻 1 的攻击命中；岩石粉碎落在时刻 2 击败敌人，时刻 2 的攻击不再发生。
    expect(b.hp).toBe(76);
    expect(b.outcome).toBe('won');
  });

  it('迅捷行动先于同一时刻的牌结算', () => {
    const b = setup([foe([hit(1, 5, { swift: true })], { hp: 5 })], ['claw']);
    play(b, 0);
    expect(b.hp).toBe(75);
    expect(b.outcome).toBe('won');
  });

  it('时间不够的牌不能打，非法行动不改变状态', () => {
    const b = setup([foe([])], ['cannon', 'cannon', 'claw']);
    expect(play(b, 0)).toBe(true);
    expect(play(b, 1)).toBe(true);
    expect(b.cursor).toBe(6);
    expect(play(b, 2)).toBe(false);
    expect(b.hand).toHaveLength(1);
    expect(legalActions(b)).toEqual([{ type: 'end' }]);
  });

  it('结束回合时结算时间轴上剩余的行动，护盾不跨回合', () => {
    const b = setup([foe([hit(6, 5)])], ['guard']);
    play(b, 0);
    expect(b.block).toBe(7);
    end(b);
    expect(b.hp).toBe(80);
    expect(b.round).toBe(2);
    expect(b.block).toBe(0);
  });
});

describe('精准防御', () => {
  it('护盾牌落在敌方攻击所在时刻才触发：护盾 1.5 倍并获得羁绊', () => {
    const b = setup([foe([hit(2, 10)])], ['guard', 'guard']);
    play(b, 0);
    expect(b.block).toBe(7);
    expect(b.bond).toBe(1);
    play(b, 1);
    // 7 + floor(7 × 1.5) = 17，随后时刻 2 的攻击打掉 10。
    expect(b.block).toBe(7);
    expect(b.bond).toBe(2);
    expect(b.stats.precise).toBe(1);
    expect(b.hp).toBe(80);
  });
});

describe('韧性与破绽', () => {
  it('韧性归零取消下一个行动，本回合增伤，下回合回满且上限加 2', () => {
    const b = setup([foe([hit(3, 9), hit(5, 9)], { poise: 3 })], ['ram', 'claw']);
    play(b, 0);
    const e = b.enemies[0];
    expect(e.broken).toBe(true);
    expect(e.actions.map((a) => a.state)).toEqual(['cancelled', 'pending']);
    expect(b.bond).toBe(2);
    play(b, 1);
    // 破甲冲撞 3，破绽中的利爪 floor(5 × 1.5) = 7。
    expect(e.hp).toBe(90);
    end(b);
    expect(b.hp).toBe(71);
    expect(e.broken).toBe(false);
    expect(e.poiseMax).toBe(5);
    expect(e.poise).toBe(5);
  });

  it('未打出破绽时冲击跨回合保留', () => {
    const b = setup([foe([], { poise: 4 })], ['claw']);
    play(b, 0);
    end(b);
    expect(b.enemies[0].poise).toBe(3);
  });

  it('克制时冲击翻倍，被克制时减半', () => {
    expect(impactRate('Vi', 'Da')).toBe(2);
    expect(impactRate('Vi', 'Va')).toBe(0.5);
    expect(impactRate('Vi', 'Vi')).toBe(1);
    expect(impactRate('Vi', 'Un')).toBe(1);
    const data = setup([foe([], { attribute: 'Da', poise: 6 })], ['ram']);
    play(data, 0);
    expect(data.enemies[0].broken).toBe(true);
    const vaccine = setup([foe([], { attribute: 'Va', poise: 2 })], ['ram']);
    play(vaccine, 0);
    expect(vaccine.enemies[0].broken).toBe(false);
    expect(vaccine.enemies[0].poise).toBe(0.5);
  });
});

describe('灼烧', () => {
  it('敌人每执行一次行动受到等同层数的伤害并减 1 层', () => {
    const b = setup([foe([hit(2, 5), hit(4, 5)], { hp: 20 })], ['fireball']);
    play(b, 0);
    expect(b.enemies[0]).toMatchObject({ hp: 16, burn: 2 });
    applyAction(b, { type: 'end' });
    // 时刻 2 烧 2，时刻 4 烧 1；两次攻击照常命中。
    expect(b.enemies[0]).toMatchObject({ hp: 13, burn: 0 });
    expect(b.hp).toBe(70);
  });

  it('被灼烧烧死的敌人不再行动', () => {
    const b = setup([foe([hit(2, 30)], { hp: 5 })], ['fireball']);
    play(b, 0);
    end(b);
    expect(b.outcome).toBe('won');
    expect(b.hp).toBe(80);
  });
});

describe('战斗内进化', () => {
  const boss = () => foe([hit(2, 10), hit(5, 8)]);

  it('进化消耗 3 羁绊，打断敌人下一个行动，并免费使用一次形态技', () => {
    const b = setup([boss()], [], { bond: 2 });
    expect(b.bond).toBe(3);
    expect(applyAction(b, { type: 'evolve' })).toBe(true);
    expect(b).toMatchObject({ bond: 0, stage: 1, cursor: 0 });
    expect(b.enemies[0].actions.map((a) => a.state)).toEqual(['cancelled', 'pending']);
    expect(applyAction(b, { type: 'skill', target: 0 })).toBe(true);
    // 排气烈焰不耗时：5 伤害，1 灼烧加古拉兽被动的 1 层。
    expect(b.cursor).toBe(0);
    expect(b.enemies[0]).toMatchObject({ hp: 95, burn: 2 });
    expect(legalActions(b).some((a) => a.type === 'skill')).toBe(false);
  });

  it('达到阶段后卡牌使用进化效果', () => {
    const b = setup([boss()], ['fireball'], { bond: 2 });
    applyAction(b, { type: 'evolve' });
    play(b, 0);
    expect(b.enemies[0]).toMatchObject({ hp: 94, burn: 4 });
  });

  it('付不起维持费就退化并疲劳，退化后本场不能再进化', () => {
    const b = setup([boss()], [], { bond: 2 });
    applyAction(b, { type: 'evolve' });
    end(b);
    // 下回合羁绊 1，低于成熟期维持费 2。
    expect(upkeep(1)).toBe(2);
    expect(b).toMatchObject({ stage: 0, ticks: 5, bond: 1 });
    expect(b.stats.degenerations).toBe(1);
    b.bond = 10;
    expect(canEvolve(b)).toBe(false);
    expect(applyAction(b, { type: 'evolve' })).toBe(false);
  });

  it('付得起维持费则保持形态', () => {
    const b = setup([boss()], [], { bond: 2 });
    applyAction(b, { type: 'evolve' });
    b.bond = 2;
    end(b);
    expect(b).toMatchObject({ stage: 1, ticks: 6, bond: 1 });
  });
});

describe('敌人特性', () => {
  it('举盾的敌人替同伴承受指定目标的攻击，破绽后失效', () => {
    const guard = foe([{ at: 1, name: '举盾', guardAllies: true, swift: true }], { poise: 1 });
    const b = setup([guard, foe([])], ['claw', 'claw']);
    play(b, 0, 1);
    expect(b.enemies.map((e) => e.hp)).toEqual([95, 100]);
    expect(b.enemies[0].broken).toBe(true);
    play(b, 1, 1);
    expect(b.enemies.map((e) => e.hp)).toEqual([95, 95]);
  });

  it('消失后的敌人不可选中', () => {
    const b = setup([foe([], { vanishAfter: 1 })], ['claw', 'claw']);
    expect(play(b, 0)).toBe(true);
    expect(legalActions(b)).toEqual([{ type: 'end' }]);
    expect(play(b, 1)).toBe(false);
  });

  it('死亡时强化存活的同伴', () => {
    const b = setup([foe([], { hp: 5, onDeathStrength: 2 }), foe([hit(3, 4)])], ['claw']);
    play(b, 0, 0);
    end(b);
    expect(b.hp).toBe(74);
  });
});

describe('旅途流程', () => {
  const win = (s: Session) => {
    // 直接清空敌人生命，再出一张牌触发结算，用来快速推进流程。
    for (const e of s.battle!.enemies.slice(1)) e.hp = 0;
    s.battle!.enemies[0].hp = 1;
    // 清掉时间轴，避免迅捷的举盾挡下这一击。
    s.battle!.enemies[0].actions = [];
    s.battle!.hand = [{ uid: 999, id: 'claw' }];
    expect(sessionAct(s, { type: 'play', uid: 999, target: 0 })).toBe(true);
  };

  it('胜利后选奖励进入下一场，带走至多 3 点羁绊', () => {
    const s = newSession(42);
    expect(s.phase).toBe('battle');
    s.battle!.bond = 9;
    win(s);
    expect(s.phase).toBe('reward');
    expect(s.bond).toBe(3);
    const offers = rewardOffers(s);
    expect(offers).toHaveLength(3);
    expect(takeReward(s, 'not-a-card')).toBe(false);
    expect(takeReward(s, offers[0])).toBe(true);
    expect(s.deck).toHaveLength(11);
    expect(s).toMatchObject({ phase: 'battle', index: 1 });
    expect(s.battle!.bond).toBe(4);
  });

  it('首领前进入营地，休息或精简二选一', () => {
    const rest = newSession(42);
    for (let i = 0; i < 4; i++) {
      win(rest);
      takeReward(rest, null);
    }
    expect(rest).toMatchObject({ phase: 'camp', index: 4 });
    const trim = structuredClone(rest);
    rest.hp = 40;
    expect(restAmount(rest)).toBe(24);
    expect(campRest(rest)).toBe(true);
    expect(rest).toMatchObject({ phase: 'battle', hp: 64 });
    expect(campTrim(trim, 0)).toBe(true);
    expect(trim.deck).toHaveLength(9);
    expect(trim.phase).toBe('battle');
    win(rest);
    expect(rest.phase).toBe('won');
    expect(rest.records).toHaveLength(5);
  });

  it('生命归零进入失败结算', () => {
    const s = newSession(42);
    s.battle!.hp = 1;
    while (s.phase === 'battle') sessionAct(s, { type: 'end' });
    expect(s.phase).toBe('lost');
    expect(s.records[0].won).toBe(false);
  });

  it('存档经过序列化后可以继续', () => {
    const s = newSession(42);
    sessionAct(s, { type: 'end' });
    const restored = JSON.parse(JSON.stringify(s)) as Session;
    const expected = structuredClone(s);
    sessionAct(restored, { type: 'end' });
    sessionAct(expected, { type: 'end' });
    expect(restored).toEqual(expected);
  });
});

describe('整局模拟', () => {
  it('同一种子结果可复现', () => {
    expect(simulateRun(42, () => makePlanner())).toEqual(simulateRun(42, () => makePlanner()));
  });

  it('不同脚本面对相同的阵容', () => {
    const a = simulateRun(7961, () => greedy);
    const b = simulateRun(7961, () => makePlanner());
    expect(a.battles[0].enemies).toEqual(b.battles[0].enemies);
    expect(b.cleared).toBeGreaterThanOrEqual(a.cleared);
  });
});
