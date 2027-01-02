import { describe, expect, it } from 'vitest';
import {
  applyAction,
  barred,
  canEvolve,
  cardTime,
  countOf,
  currentForm,
  defaultKeep,
  evolveCost,
  legalActions,
  startBattle,
} from '../src/game/battle';
import type { BattleSetup } from '../src/game/battle';
import { CARDS, ENEMIES } from '../src/game/content';
import type { EnemyActionDef, EnemyDef } from '../src/game/types';

const foe = (actions: EnemyActionDef[], over: Partial<EnemyDef> = {}): EnemyDef => ({
  id: 'dummy',
  name: '木桩',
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
    deck: Array.from({ length: 12 }, () => 'claw'),
    enemies,
    hp: 80,
    maxHp: 80,
    ...over,
  });
  b.hand = hand.map((id, index) => ({ uid: 100 + index, id }));
  return b;
}
type TestBattle = ReturnType<typeof setup>;
const play = (b: TestBattle, index: number, target = 0, at?: number) =>
  applyAction(b, { type: 'play', uid: 100 + index, target, at });
const end = (b: TestBattle, keep?: number[]) => applyAction(b, { type: 'end', keep });
/** 直接给足羁绊并进化。 */
function evolve(b: TestBattle) {
  b.bond = 5;
  expect(applyAction(b, { type: 'evolve' })).toBe(true);
}
const states = (b: TestBattle, enemy = 0) => b.enemies[enemy].actions.map((a) => a.state);

describe('时间轴', () => {
  it('牌在落点结算，途经时刻的敌方行动先结算，同一时刻牌先结算', () => {
    const b = setup([foe([hit(1, 4), hit(2, 6)], { hp: 13 })], ['rock']);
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
    const before = structuredClone(b);
    expect(play(b, 2)).toBe(false);
    expect(b).toEqual(before);
    expect(legalActions(b)).toEqual([{ type: 'end' }]);
  });

  it('结束回合时结算时间轴上剩余的行动，护盾不跨回合', () => {
    const b = setup([foe([hit(6, 5)])], ['guard']);
    play(b, 0);
    expect(b.block).toBe(5);
    end(b);
    expect(b).toMatchObject({ hp: 80, round: 2, cursor: 0, block: 0 });
  });

  it('提速减少下一张有耗时的牌的耗时', () => {
    const b = setup([foe([])], ['rush', 'step', 'rock']);
    play(b, 0);
    play(b, 1);
    // 疾步本来就不耗时，不会用掉提速。
    expect(cardTime(b, 'rock')).toBe(1);
    play(b, 2);
    expect(b.cursor).toBe(1);
    expect(cardTime(b, 'rock')).toBe(2);
  });
});

describe('精准防御', () => {
  it('护盾牌落在敌方攻击所在时刻才触发：护盾加 4 并获得羁绊', () => {
    const b = setup([foe([hit(2, 10)])], ['guard', 'guard']);
    play(b, 0);
    expect(b).toMatchObject({ block: 5, bond: 1 });
    play(b, 1);
    // 5 + (5 + 4) = 14，随后时刻 2 的攻击打掉 10。
    expect(b).toMatchObject({ block: 4, bond: 2, hp: 80 });
    expect(b.stats.precise).toBe(1);
  });

  it('不耗时的护盾和迅捷攻击都不算精准', () => {
    const still = setup([foe([hit(1, 5)])], ['step']);
    play(still, 0);
    expect(still.stats.precise).toBe(0);
    const swift = setup([foe([hit(1, 5, { swift: true })])], ['guard']);
    play(swift, 0);
    expect(swift).toMatchObject({ hp: 75, block: 5 });
    expect(swift.stats.precise).toBe(0);
  });
});

describe('韧性与破绽', () => {
  it('韧性归零取消下一个行动，本回合增伤，下回合回满且上限加 2', () => {
    const b = setup([foe([hit(3, 9), hit(5, 9)], { poise: 3 })], ['ram', 'claw']);
    play(b, 0);
    const e = b.enemies[0];
    expect(e.broken).toBe(true);
    expect(states(b)).toEqual(['cancelled', 'pending']);
    expect(b.bond).toBe(2);
    play(b, 1);
    // 破势 8，破绽中的利爪 6 × 1.5 = 9。
    expect(e.hp).toBe(83);
    end(b);
    expect(b.hp).toBe(71);
    expect(e).toMatchObject({ broken: false, poise: 5, poiseMax: 5 });
  });

  it('未打出破绽时，削减的韧性跨回合保留', () => {
    const b = setup([foe([], { poise: 4 })], ['claw']);
    play(b, 0);
    end(b);
    expect(b.enemies[0].poise).toBe(3);
  });
});

describe('进化', () => {
  it('花 5 羁绊，不耗时，手牌翻到进化面，回合结束后恢复', () => {
    const b = setup([foe([])], ['claw', 'cannon', 'claw']);
    b.bond = 4;
    expect(canEvolve(b)).toBe(false);
    b.bond = 8;
    expect(applyAction(b, { type: 'evolve' })).toBe(true);
    expect(b).toMatchObject({ bond: 3, evolved: true, cursor: 0 });
    play(b, 0);
    // 进化面的利爪打两段。
    expect(b.enemies[0].hp).toBe(88);
    expect(cardTime(b, 'cannon')).toBe(2);
    b.bond = 8;
    expect(canEvolve(b)).toBe(false);
    end(b);
    expect(b.evolved).toBe(false);
    expect(cardTime(b, 'cannon')).toBe(3);
  });

  it('形态由阶段与路线决定，平时是成长期', () => {
    const form = (tier: number, route: BattleSetup['route']) => {
      const b = setup([foe([])], [], { tier, route });
      expect(currentForm(b)).toBe('guilmon');
      evolve(b);
      return currentForm(b);
    };
    expect(form(1, null)).toBe('growlmon');
    expect(form(2, 'duke')).toBe('wargrowlmon');
    expect(form(3, 'duke')).toBe('dukemon');
    expect(form(2, 'megidra')).toBe('blackwargrowlmon');
    expect(form(3, 'megidra')).toBe('megidramon');
  });

  it('路线被动只在进化期间生效', () => {
    const b = setup([foe([hit(1, 5)])], ['guard'], { route: 'duke', tier: 2 });
    play(b, 0);
    expect(b.enemies[0].hp).toBe(100);
    const evolved = setup([foe([hit(1, 5)])], ['guard'], { route: 'duke', tier: 2 });
    evolve(evolved);
    play(evolved, 0);
    expect(evolved.enemies[0].hp).toBe(96);
  });
});

describe('红莲骑士兽：防守反击', () => {
  it('走上这条路线后，护盾早 1 格也算精准，反伤给那一格的敌人', () => {
    const early = (at: number, route: BattleSetup['route']) => {
      const b = setup([foe([hit(at, 10)])], ['guard'], { route, tier: 2 });
      evolve(b);
      play(b, 0);
      return b;
    };
    const b = early(2, 'duke');
    // 进化面的防御 9，精准再加 4。
    expect(b).toMatchObject({ block: 13, stats: { precise: 1 } });
    expect(b.enemies[0].hp).toBe(96);
    expect(early(3, 'duke').stats.precise).toBe(0);
    expect(early(2, 'megidra').stats.precise).toBe(0);
    // 两格都有攻击时，只算正好的那一格。
    const both = setup([foe([hit(1, 4)]), foe([hit(2, 4)])], ['guard'], { route: 'duke', tier: 2 });
    evolve(both);
    play(both, 0);
    expect(both.stats.precise).toBe(1);
    expect(both.enemies.map((e) => e.hp)).toEqual([96, 100]);
  });

  it('圣盾精准时，下一次攻击翻倍一次；不精准则没有', () => {
    const b = setup([foe([hit(1, 5)])], ['aegis', 'claw', 'claw']);
    play(b, 0);
    // 护盾 7，精准加 4，挡下 5。
    expect(b).toMatchObject({ counter: true, block: 6 });
    play(b, 1);
    expect(b.enemies[0].hp).toBe(88);
    play(b, 2);
    expect(b.enemies[0].hp).toBe(82);
    const miss = setup([foe([hit(3, 5)])], ['aegis']);
    play(miss, 0);
    expect(miss.counter).toBe(false);
  });

  it('盾反只在精准时反伤；圣枪迎着攻击落下时伤害翻倍', () => {
    const b = setup([foe([hit(1, 7), hit(3, 9)])], ['riposte', 'lance']);
    play(b, 0);
    expect(b.enemies[0].hp).toBe(92);
    play(b, 1);
    // 圣枪 16 × 2，先于同一格的攻击。
    expect(b.enemies[0].hp).toBe(60);
    const late = setup([foe([hit(1, 7), hit(3, 9)])], ['lance']);
    play(late, 0);
    expect(late.enemies[0].hp).toBe(84);
    // 强化不算攻击。
    const calm = setup([foe([{ at: 2, name: '强化', strength: 1 }])], ['lance']);
    play(calm, 0);
    expect(calm.enemies[0].hp).toBe(84);
  });

  it('不动之盾让护盾留到下回合', () => {
    const b = setup([foe([])], ['bulwark']);
    play(b, 0);
    end(b);
    expect(b.block).toBe(CARDS.bulwark.shield);
    end(b);
    expect(b.block).toBe(0);
  });
});

describe('灭世魔龙兽：灼烧引爆', () => {
  it('敌人每次行动前受到等同层数的伤害并减 1 层', () => {
    const b = setup([foe([hit(2, 5), hit(4, 5)], { hp: 30 })], ['fireball']);
    play(b, 0);
    // 火球 9，随后时刻 2 行动前烧 3。
    expect(b.enemies[0]).toMatchObject({ hp: 18, burn: 2 });
    end(b);
    expect(b.enemies[0]).toMatchObject({ hp: 16, burn: 1 });
    expect(b.hp).toBe(70);
  });

  it('被灼烧烧死的敌人不再行动', () => {
    const b = setup([foe([hit(2, 30)], { hp: 11 })], ['fireball']);
    play(b, 0);
    expect(b).toMatchObject({ outcome: 'won', hp: 80 });
  });

  it('引爆消耗全部灼烧，进化面不消耗', () => {
    const b = setup([foe([])], ['detonate']);
    b.enemies[0].burn = 5;
    play(b, 0);
    expect(b.enemies[0]).toMatchObject({ hp: 55, burn: 0 });
    const evolved = setup([foe([])], ['detonate']);
    evolved.enemies[0].burn = 5;
    evolve(evolved);
    play(evolved, 0);
    expect(evolved.enemies[0]).toMatchObject({ hp: 62, burn: 5 });
  });

  it('余烬护甲按场上全部灼烧加护盾，每 3 层加 1，不足 3 层不算', () => {
    const b = setup([foe([]), foe([])], ['ember']);
    b.enemies[0].burn = 4;
    b.enemies[1].burn = 4;
    play(b, 0);
    expect(b.block).toBe(6 + 2);
  });
});

describe('沙古牙兽：符印连锁', () => {
  it('踩中正要行动的敌人时伤害翻倍，且先于它的行动', () => {
    const b = setup([foe([hit(4, 9)], { poise: 1 })], ['charm']);
    expect(play(b, 0, 0, 4)).toBe(true);
    expect(b.seals).toMatchObject([{ round: 1, at: 4, power: 8 }]);
    end(b);
    // 踩中 16，并削掉最后 1 点韧性打断了攻击。
    expect(b.enemies[0].hp).toBe(84);
    expect(b.hp).toBe(80);
  });

  it('没有敌人行动的时刻只造成一倍伤害', () => {
    const b = setup([foe([hit(4, 9)])], ['charm']);
    play(b, 0, 0, 5);
    end(b);
    expect(b.enemies[0].hp).toBe(92);
    expect(b.hp).toBe(71);
  });

  it('不晚于落点的时刻算下回合，连放会接到下一回合', () => {
    const b = setup([foe([])], ['charm', 'twinseal']);
    play(b, 0, 0, 2);
    expect(b.seals).toMatchObject([{ round: 2, at: 2 }]);
    play(b, 1, 0, 6);
    expect(b.seals.slice(1)).toMatchObject([
      { round: 1, at: 6 },
      { round: 2, at: 1 },
    ]);
    end(b);
    expect(b.enemies[0].hp).toBe(95);
    end(b);
    expect(b.enemies[0].hp).toBe(82);
    expect(b.seals).toEqual([]);
  });

  it('必须指定时刻；解印立即触发场上全部符印', () => {
    const b = setup([foe([hit(6, 9)])], ['twinseal', 'release']);
    expect(play(b, 0)).toBe(false);
    play(b, 0, 0, 5);
    play(b, 1);
    // 解印 4，两枚符印各 5 × 1.5 四舍五入成 8，不算踩中。
    expect(b.enemies[0].hp).toBe(80);
    expect(b.seals).toEqual([]);
  });
});

describe('葛叶兽：推迟行动', () => {
  it('管狐在推迟过敌人的回合不花时间，也不会用掉提速', () => {
    const b = setup([foe([hit(6, 9)])], ['pipefox', 'shade', 'rush', 'pipefox']);
    expect(cardTime(b, 'pipefox')).toBe(1);
    play(b, 1);
    expect(cardTime(b, 'pipefox')).toBe(0);
    play(b, 2);
    play(b, 0);
    expect(b).toMatchObject({ cursor: 1, haste: 1 });
    expect(b.enemies[0].hp).toBe(100 - CARDS.pipefox.damage!);
    end(b);
    expect(cardTime(b, 'pipefox')).toBe(1);
  });

  it('饭纲跟着踩中的行动走，每推迟一格更痛，出手时咬住它', () => {
    const b = setup([foe([hit(4, 9)])], ['izuna', 'bind']);
    play(b, 0, 0, 4);
    expect(b.seals).toMatchObject([{ at: 4, power: 10, hunt: 4 }]);
    play(b, 1);
    expect(b.seals).toMatchObject([{ at: 5, power: 14 }]);
    end(b);
    expect(b.enemies[0].hp).toBe(100 - CARDS.bind.damage! - 28);
    expect(b.seals).toEqual([]);
  });

  it('饭纲跟的行动被推出时间轴或被打断，立刻咬上去', () => {
    const out = setup([foe([hit(6, 9)])], ['izuna', 'bind']);
    play(out, 0, 0, 6);
    play(out, 1);
    expect(states(out)).toEqual(['cancelled']);
    expect(out.seals).toEqual([]);
    expect(out.enemies[0].hp).toBe(100 - CARDS.bind.damage! - (10 + 4) * 2);
    // 打出破绽时也一样；破绽中的敌人多受一半伤害。
    const broken = setup([foe([hit(5, 9)], { poise: 1 })], ['izuna', 'claw']);
    play(broken, 0, 0, 5);
    play(broken, 1);
    expect(states(broken)).toEqual(['cancelled']);
    expect(broken.enemies[0].hp).toBe(100 - CARDS.claw.damage! - 30);
    end(broken);
    expect(broken.seals).toEqual([]);
  });

  it('饭纲只认定一个行动：别的敌人后来挪过来再挪走，它不会换', () => {
    const b = setup([foe([hit(4, 9)]), foe([hit(5, 9)])], ['izuna', 'bind', 'bind']);
    play(b, 0, 0, 4);
    play(b, 1, 0);
    expect(b.seals).toMatchObject([{ at: 5, prey: { enemy: 0, action: 0 } }]);
    play(b, 2, 1);
    expect(b.enemies[1].delayed).toBe(1);
    expect(b.seals).toMatchObject([{ at: 5, power: 14 }]);
  });

  it('没踩中行动的饭纲就是一枚普通符印；咬死敌人也不会出错', () => {
    const b = setup([foe([hit(6, 9)])], ['izuna', 'bind']);
    play(b, 0, 0, 4);
    play(b, 1);
    expect(b.seals).toMatchObject([{ at: 4, power: 10 }]);
    const dead = setup([foe([hit(5, 9), hit(6, 9)], { hp: 14 })], ['izuna', 'bind']);
    play(dead, 0, 0, 6);
    play(dead, 1);
    expect(dead.outcome).toBe('won');
  });

  it('纸人的符印踩中敌人时把它推迟一格，正好在同一格的饭纲跟着走', () => {
    const b = setup([foe([hit(3, 9)])], ['izuna', 'paper']);
    play(b, 1, 0, 3);
    play(b, 0, 0, 3);
    expect(b.seals).toHaveLength(2);
    end(b);
    // 纸人 5 × 2，推迟后饭纲 14 × 2。
    expect(b.enemies[0].hp).toBe(62);
    expect(b.stats.delayed).toBe(1);
  });

  it('敌人剩余的行动整体后移，移出时间轴就取消', () => {
    const b = setup([foe([hit(3, 9), hit(6, 9)])], ['bind']);
    play(b, 0);
    expect(b.enemies[0].actions).toMatchObject([
      { at: 4, state: 'pending' },
      { at: 7, state: 'cancelled' },
    ]);
    end(b);
    // 剩下的一次 9 伤害，缚咒的 3 护盾挡掉一些。
    expect(b.hp).toBe(74);
  });

  it('每个敌人每回合最多推迟 3 格', () => {
    const b = setup([foe([hit(3, 9)])], ['slumber', 'slumber', 'shade']);
    play(b, 0);
    play(b, 1);
    expect(b.enemies[0]).toMatchObject({ delayed: 3, actions: [{ at: 6 }] });
    play(b, 2);
    expect(b.enemies[0]).toMatchObject({ delayed: 3, actions: [{ at: 6 }] });
  });

  it('伏击按推迟的格数追加伤害；进化期间推迟本身也造成伤害', () => {
    const b = setup([foe([hit(3, 9)])], ['bind', 'ambush'], {
      partner: 'renamon',
      route: 'kuzuha',
      tier: 2,
    });
    evolve(b);
    play(b, 0);
    // 缚咒 7，推迟 2 格各 2。
    expect(b.enemies[0].hp).toBe(89);
    play(b, 1);
    // 伏击 7 + 2 × 5。
    expect(b.enemies[0].hp).toBe(72);
  });

  it('挑衅让行动提前，但不会早于指针的下一格', () => {
    const b = setup([foe([hit(4, 9)])], ['provoke', 'claw', 'claw', 'provoke']);
    play(b, 0);
    expect(b.enemies[0].actions[0].at).toBe(3);
    play(b, 1);
    play(b, 2);
    play(b, 3);
    expect(b.enemies[0].actions[0].at).toBe(3);
  });
});

describe('留牌', () => {
  it('留下指定的牌，其余进弃牌堆，再抽 5 张', () => {
    const b = setup([foe([])], ['guard', 'claw', 'rock', 'claw']);
    expect(end(b, [100, 101, 102])).toBe(false);
    expect(b.round).toBe(1);
    expect(end(b, [100, 102])).toBe(true);
    expect(b.hand).toHaveLength(7);
    expect(b.hand.slice(0, 2).map((card) => card.id)).toEqual(['guard', 'rock']);
    expect(b.discard.map((card) => card.uid)).toEqual([101, 103]);
  });

  it('没有指定时，下回合有重击就先留护盾', () => {
    const heavy = foe([], { pattern: [[], [hit(5, 30)]] });
    expect(defaultKeep(setup([heavy], ['cannon', 'guard', 'block']))).toEqual([102, 101]);
    expect(defaultKeep(setup([foe([])], ['guard', 'claw', 'cannon']))).toEqual([102, 101]);
  });
});

describe('敌人牌', () => {
  const withLoot = (loot: string, enemies = [foe([])]) => {
    const b = setup(enemies, []);
    b.hand = [{ uid: 100, id: loot }];
    return b;
  };

  it('放进牌组后和别的牌一样抽、留、弃；隐身和霸王拳每场只能用一次', () => {
    const b = startBattle({
      seed: 1,
      deck: Array.from({ length: 5 }, () => 'nibble'),
      enemies: [foe([])],
      hp: 80,
      maxHp: 80,
    });
    expect(b.hand.map((card) => card.id)).toEqual(Array(5).fill('nibble'));
    applyAction(b, { type: 'play', uid: b.hand[0].uid, target: 0 });
    expect(b.enemies[0].hp).toBe(88);
    expect(b.discard.map((card) => card.id)).toEqual(['nibble']);
    // 留 2 张，其余的弃掉重洗，又都抽回来。
    end(
      b,
      b.hand.slice(0, 2).map((card) => card.uid),
    );
    expect(b.hand).toHaveLength(5);
    expect(b.exhausted).toEqual([]);
    for (const id of ['vanish', 'overlord']) {
      const once = withLoot(id);
      play(once, 0);
      expect(once.exhausted.map((card) => card.id)).toEqual([id]);
    }
  });

  it('只有在破绽时击败，才会掉下它的牌', () => {
    const kill = (broken: boolean, id: string) => {
      const b = setup([foe([], { id, hp: 5 }), foe([])], ['claw']);
      b.enemies[0].broken = broken;
      play(b, 0);
      expect(b.enemies[0].hp).toBeLessThanOrEqual(0);
      return b.drops;
    };
    expect(kill(true, 'kuramon')).toEqual(['kuramon']);
    expect(kill(false, 'kuramon')).toEqual([]);
    // 首领没有牌可掉。
    expect(ENEMIES).toHaveProperty('beelzebumon');
    expect(kill(true, 'beelzebumon')).toEqual([]);
  });

  it('隐身躲开之后的一次攻击，再下一次照常受伤，回合结束就失效', () => {
    const b = withLoot('vanish', [foe([hit(4, 10), hit(5, 7)])]);
    play(b, 0);
    expect(b.dodge).toBe(1);
    end(b);
    expect(b.hp).toBe(73);
    const spare = withLoot('vanish');
    play(spare, 0);
    end(spare);
    expect(spare.dodge).toBe(0);
  });
});

describe('进化条件的计数', () => {
  it('按打出的张数算，两面都算；提前敌人的牌不算推迟', () => {
    const b = setup([foe([hit(6, 1)])], ['fireball', 'charm', 'shade', 'claw', 'provoke']);
    evolve(b);
    play(b, 0);
    play(b, 1, 0, 6);
    expect(b.stats).toMatchObject({ burnCards: 1, sealCards: 1, delayCards: 0 });
    end(b);
    b.hand = ['shade', 'claw', 'provoke'].map((id, index) => ({ uid: 100 + index, id }));
    for (const index of [0, 1, 2]) play(b, index);
    expect(b.stats).toMatchObject({ burnCards: 1, sealCards: 1, delayCards: 1 });
  });
});

describe('敌人特性', () => {
  it('举盾的敌人替同伴承受指定目标的攻击，破绽后失效', () => {
    const guard = foe([{ at: 1, name: '举盾', guardAllies: true, swift: true }], { poise: 1 });
    const b = setup([guard, foe([])], ['claw', 'claw']);
    play(b, 0, 1);
    expect(b.enemies.map((e) => e.hp)).toEqual([94, 100]);
    expect(b.enemies[0].broken).toBe(true);
    play(b, 1, 1);
    expect(b.enemies.map((e) => e.hp)).toEqual([94, 94]);
  });

  it('隐身后不可选中，符印仍能打中', () => {
    const b = setup([foe([], { vanishAfter: 1 })], ['foxfire', 'claw']);
    expect(play(b, 0, 0, 3)).toBe(true);
    expect(legalActions(b)).toEqual([{ type: 'end' }]);
    expect(play(b, 1)).toBe(false);
    end(b);
    expect(b.enemies[0].hp).toBe(90);
  });

  it('死亡时强化存活的同伴', () => {
    const b = setup([foe([], { hp: 5, onDeathStrength: 2 }), foe([hit(3, 4)])], ['claw']);
    play(b, 0, 0);
    end(b);
    expect(b.hp).toBe(74);
  });
});

describe('辅助类的敌人', () => {
  it('祷告让活着的全体敌人回复，不超过上限；打断了就没有', () => {
    const pray = { at: 2, name: '祷告', heal: 9 };
    const b = setup([foe([pray]), foe([])], ['claw']);
    b.enemies[0].hp -= 4;
    b.enemies[1].hp -= 20;
    const [one, two] = b.enemies.map((e) => e.hp);
    end(b);
    expect(b.enemies.map((e) => e.hp)).toEqual([one + 4, two + 9]);
    const stopped = setup([foe([pray], { poise: 1 })], ['claw']);
    stopped.enemies[0].hp -= 20;
    play(stopped, 0);
    const { hp } = stopped.enemies[0];
    end(stopped);
    expect(stopped.enemies[0].hp).toBe(hp);
  });

  it('催眠曲唱完少一点羁绊，没有羁绊时不会变成负数', () => {
    const song = { at: 3, name: '催眠曲', unbond: 1 };
    const b = setup([foe([song])], ['claw']);
    b.bond = 3;
    end(b);
    // 下回合开始照常加 1。
    expect(b.bond).toBe(3);
    b.bond = 0;
    end(b);
    expect(b.bond).toBe(1);
  });
});

describe('噬能', () => {
  /** 小妖兽的战斗，先攒好几点噬能。 */
  const imp = (hand: string[], charge = 0, over: Partial<BattleSetup> = {}) => {
    const b = setup([foe([])], hand, { partner: 'impmon', ...over });
    b.charge = charge;
    return b;
  };

  it('最多 6 点，跨回合保留；别的搭档打出破绽时没有', () => {
    const b = imp(['prank', 'prank', 'prank', 'prank']);
    for (const i of [0, 1, 2, 3]) play(b, i);
    expect(b.charge).toBe(6);
    end(b);
    expect(b).toMatchObject({ round: 2, charge: 6 });
    for (const [partner, charge] of [
      ['impmon', 2],
      ['guilmon', 0],
    ] as const) {
      const other = setup([foe([], { poise: 1 })], ['claw'], { partner });
      play(other, 0);
      expect(other.enemies[0].broken).toBe(true);
      expect(other.charge).toBe(charge);
    }
  });

  it('消耗牌有多少用多少，每点多打一段，用掉的记进条件', () => {
    const b = imp(['night', 'finale'], 5);
    play(b, 0);
    // 3 伤害打 1 + 3 段。
    expect(b).toMatchObject({ charge: 2 });
    expect(b.enemies[0]).toMatchObject({ hp: 88, burn: 1 });
    play(b, 1);
    expect(b.charge).toBe(0);
    expect(b.enemies[0].hp).toBe(88 - 6 * 3);
    expect(b.stats.spent).toBe(5);
  });

  it('不多打一段的消耗牌：加伤害或回血', () => {
    const b = imp(['deathshot', 'feast'], 4, { hp: 50 });
    play(b, 0);
    expect(b.enemies[0].hp).toBe(100 - 24 - 4 * 7);
    b.charge = 6;
    play(b, 1);
    expect(b).toMatchObject({ hp: 56, charge: 0 });
  });

  it('偷招取消敌人的下一个行动，换来它的敌人牌；首领没有牌可偷', () => {
    const steal = (id: string) => {
      const b = setup([foe([hit(4, 10)], { id })], ['snatch'], { partner: 'impmon' });
      play(b, 0);
      expect(states(b)).toEqual(['cancelled']);
      expect(b.stats.cancelled).toBe(1);
      end(b, []);
      expect(b.hp).toBe(80);
      return b;
    };
    const taken = setup([foe([hit(4, 10)], { id: 'goblimon' })], ['snatch'], { partner: 'impmon' });
    play(taken, 0);
    expect(taken.hand.map((card) => card.id)).toEqual(['club']);
    steal('goblimon');
    steal('beelzebumon');
    const boss = setup([foe([hit(4, 10)], { id: 'beelzebumon' })], ['snatch']);
    play(boss, 0);
    expect(boss.hand).toEqual([]);
  });
});

describe('吸血', () => {
  it('真的伤到敌人才回复，被护盾全挡下就没有', () => {
    const b = setup([foe([], { poise: 99 })], ['fang', 'fang']);
    b.hp = 50;
    b.enemies[0].block = 7;
    play(b, 0);
    expect(b.hp).toBe(50);
    play(b, 1);
    expect(b.hp).toBe(51);
    // 敌人牌也照这条算。
    const claw = setup([foe([], { poise: 99 })], ['deathclaw', 'deathclaw']);
    claw.hp = 50;
    claw.enemies[0].block = 15;
    play(claw, 0);
    expect(claw.hp).toBe(50);
    play(claw, 1);
    expect(claw.hp).toBe(54);
  });

  it('每段、每个敌人各算一次，合在一起回复，不超过上限', () => {
    const b = setup([foe([]), foe([])], ['bats', 'nightraid', 'nightraid']);
    b.hp = 50;
    play(b, 0);
    expect(b.hp).toBe(52);
    play(b, 1);
    expect(b.hp).toBe(56);
    expect(b.events.filter((event) => event.kind === 'heal')).toHaveLength(1);
    b.hp = 79;
    play(b, 2);
    expect(b.hp).toBe(80);
  });

  it('付完生命会倒下的牌打不出，刚好剩 1 点可以', () => {
    const b = setup([foe([])], ['torrent', 'overheat']);
    b.hp = 3;
    expect(play(b, 0)).toBe(false);
    expect(legalActions(b)).toHaveLength(2);
    b.hp = 1;
    expect(legalActions(b)).toEqual([{ type: 'end' }]);
    b.hp = 4;
    expect(play(b, 0)).toBe(true);
    expect(b.hp).toBe(1);
    expect(b.enemies[0].hp).toBe(72);
  });

  it('这一回合付得越多，靠它变强的牌越强，下回合重新算', () => {
    const b = setup([foe([], { poise: 99 })], ['torrent', 'bloodwing', 'deathscream']);
    play(b, 0);
    play(b, 1);
    expect(b.block).toBe(9 + 2 * 3);
    play(b, 2);
    expect(b.enemies[0].hp).toBe(100 - 28 - 20 - 9);
    end(b);
    expect(b.paid).toBe(0);
  });

  it('付生命的和会咬的都算吸血牌', () => {
    const b = setup([foe([])], ['bloodrite', 'fang', 'claw', 'deathscream']);
    for (let i = 0; i < 4; i++) play(b, i);
    expect(b.stats.bloodCards).toBe(3);
  });
});

describe('小妖兽的进化', () => {
  const on = (route: BattleSetup['route'], tier: number, hand: string[] = [], foes = [foe([])]) =>
    setup(foes, hand, { partner: 'impmon', route, tier });

  it('第一战还没有形态可变，羁绊满了也不能进化', () => {
    const b = on(null, 1);
    b.bond = 8;
    expect(canEvolve(b)).toBe(false);
    expect(applyAction(b, { type: 'evolve' })).toBe(false);
    const next = on('sorcery', 1);
    evolve(next);
    expect(currentForm(next)).toBe('sorcerymon');
  });

  it('幻影兽和斗牛士兽只花 4 格羁绊，幻影兽到最后也不再变', () => {
    for (const [route, bond] of [
      ['phantom', 4],
      ['matador', 4],
      ['vamdemon', 5],
    ] as const) {
      const b = on(route, 2);
      b.bond = bond - 1;
      expect(canEvolve(b), route).toBe(false);
      b.bond = bond;
      expect(applyAction(b, { type: 'evolve' }), route).toBe(true);
      expect(b.bond).toBe(0);
    }
    const last = on('phantom', 3);
    evolve(last);
    expect(currentForm(last)).toBe('phantomon');
  });

  it('幻影兽每推迟一格得 2 噬能，斗牛士兽进化时直接得到，别西卜兽没有', () => {
    const b = on('phantom', 2, ['shade'], [foe([hit(3, 5)])]);
    evolve(b);
    play(b, 0);
    // 进化面推迟两格。
    expect(b.charge).toBe(4);
    for (const [tier, charge] of [
      [2, 3],
      [3, 0],
    ]) {
      const other = on('matador', tier);
      evolve(other);
      expect(other.charge).toBe(charge);
    }
  });

  it('吸血魔兽进化时每咬中一个敌人多回复，连打几段也只多一次', () => {
    const b = on('vamdemon', 2, ['bats', 'nightraid'], [foe([]), foe([])]);
    evolve(b);
    b.hp = 30;
    play(b, 0);
    // 三段各回复 1，另加 4。
    expect(b.hp).toBe(37);
    play(b, 1);
    // 两个敌人各回复 3，各加 4。
    expect(b.hp).toBe(51);
  });

  describe('别西卜兽的双枪', () => {
    const guns = (hand: string[], foes = [foe([], { poise: 99 })], charge = 3) => {
      const b = on('matador', 3, hand, foes);
      evolve(b);
      b.charge = charge;
      return b;
    };

    it('进化后第一次耗噬能的攻击再打一轮，伤害减半，不再耗噬能和时间', () => {
      const b = guns(['finale', 'finale'], undefined, 2);
      play(b, 0);
      // 9 伤害打 3 段，再补 5 伤害打 3 段。
      expect(b.enemies[0].hp).toBe(100 - 27 - 15);
      expect(b).toMatchObject({ charge: 0, cursor: 2, stats: { spent: 2 } });
      expect(b.events.filter((event) => event.source === 'twin')).toHaveLength(3);
      // 一回合只有一次。
      b.charge = 2;
      play(b, 1);
      expect(b.enemies[0].hp).toBe(58 - 27);
    });

    it('没有噬能可用、不耗噬能的攻击都不算', () => {
      const b = guns(['finale', 'claw', 'finale'], undefined, 0);
      play(b, 0);
      play(b, 1);
      expect(b.enemies[0].hp).toBe(100 - 9 - 12);
      b.charge = 1;
      play(b, 2);
      expect(b.enemies[0].hp).toBe(79 - 18 - 10);
    });

    it('补的一轮不削韧性，但吃得到前一轮打出的破绽', () => {
      const b = guns(['finale'], [foe([], { poise: 5 })], 2);
      play(b, 0);
      expect(b.enemies[0].poise).toBe(2);
      const open = guns(['finale'], [foe([], { poise: 3 })], 2);
      play(open, 0);
      // 补的每段 5，破绽中是 7。
      expect(open.enemies[0].hp).toBe(100 - 27 - 21);
    });

    it('目标倒下了就打别人；打全体的再打一遍全体', () => {
      const b = guns(['finale'], [foe([], { hp: 20 }), foe([])], 2);
      play(b, 0);
      expect(b.enemies.map((e) => e.hp > 0)).toEqual([false, true]);
      expect(b.enemies[1].hp).toBe(100 - 15);
      const all = guns(['gale'], [foe([], { poise: 99 }), foe([], { poise: 99 })], 1);
      play(all, 0);
      // 11 伤害打 2 段，再补 6 伤害打 2 段。
      expect(all.enemies.map((e) => e.hp)).toEqual([66, 66]);
    });

    it('没进化、还是斗牛士兽时都没有', () => {
      const plain = on('matador', 3, ['finale']);
      plain.charge = 2;
      play(plain, 0);
      expect(plain.enemies[0].hp).toBe(100 - 18);
      const young = on('matador', 2, ['finale']);
      evolve(young);
      play(young, 0);
      expect(young.events.some((event) => event.source === 'twin')).toBe(false);
    });
  });

  it('疾风形态进化时攒满噬能，这一回合用了也不减少', () => {
    const b = on('blaster', 1, ['night', 'finale'], [foe([], { poise: 99 })]);
    evolve(b);
    expect(b.charge).toBe(6);
    play(b, 0);
    play(b, 1);
    expect(b.charge).toBe(6);
    // 进化面：5 伤害打 4 段，再 9 伤害打 7 段。
    expect(b.enemies[0].hp).toBe(100 - 20 - 63);
    end(b);
    b.hand = [{ uid: 1, id: 'night' }];
    applyAction(b, { type: 'play', uid: 1, target: 0 });
    expect(b.charge).toBe(3);
  });
});

describe('精英的规矩', () => {
  it('红瞳每回合定住一张手牌，打不出；精准防御解开，下回合再定一张', () => {
    const b = setup([foe([hit(1, 5)], { rule: 'glare' })], ['claw', 'claw', 'guard']);
    expect(b.locked).not.toBeNull();
    b.locked = 100;
    expect(play(b, 0)).toBe(false);
    // 同名的另一张不受影响。
    expect(legalActions(b)).toContainEqual({ type: 'play', uid: 101, target: 0, at: undefined });
    expect(play(b, 2)).toBe(true);
    expect(b.stats.precise).toBe(1);
    expect(b.locked).toBeNull();
    expect(play(b, 0)).toBe(true);
    end(b);
    expect(b.hand.some((card) => card.uid === b.locked)).toBe(true);
  });

  it('冰结在它要出手的一格：牌不能停在上面，可以越过去，符印照样能放', () => {
    const b = setup([foe([hit(2, 5)], { rule: 'ice' })], ['rock', 'claw', 'claw', 'charm']);
    expect(b.ice).toBe(2);
    expect(barred(b, 100, 2)).toBe('ice');
    expect(play(b, 0)).toBe(false);
    expect(play(b, 1)).toBe(true);
    // 再打一张耗时 1 的也会停在冰上，耗时 2 的越过去。
    expect(play(b, 2)).toBe(false);
    expect(play(b, 3, 0, 2)).toBe(true);
    expect(b.cursor).toBe(3);
    expect(b.seals).toMatchObject([{ round: 2, at: 2 }]);
  });

  it('吸走多少生命就回复多少，挡下的不算，不会超过上限', () => {
    const b = setup([foe([hit(1, 20)], { rule: 'drain' })], ['guard']);
    b.enemies[0].hp = 50;
    b.block = 8;
    end(b);
    expect(b.hp).toBe(68);
    expect(b.enemies[0].hp).toBe(62);
    b.enemies[0].hp = 95;
    end(b);
    expect(b.enemies[0].hp).toBe(100);
  });

  it('露出破绽之前伤害减半，灼烧也一样；破绽时照常 1.5 倍', () => {
    const b = setup([foe([hit(6, 1)], { rule: 'armor' })], ['claw', 'claw']);
    play(b, 0);
    expect(b.enemies[0].hp).toBe(97);
    b.enemies[0].burn = 5;
    b.enemies[0].broken = true;
    play(b, 1);
    expect(b.enemies[0].hp).toBe(88);
    b.enemies[0].broken = false;
    end(b);
    expect(b.enemies[0].hp).toBe(85);
  });

  it('打在护盾上的伤害弹回来，自己的护盾挡得住；没有护盾就不弹', () => {
    const b = setup([foe([], { rule: 'mirror' })], ['claw', 'claw', 'claw']);
    b.enemies[0].block = 8;
    b.block = 4;
    play(b, 0);
    expect(b).toMatchObject({ hp: 78, block: 0 });
    play(b, 1);
    expect(b.hp).toBe(76);
    play(b, 2);
    expect(b.hp).toBe(76);
    // 弹回来的也会打倒自己，之后什么都不再发生。
    const last = setup([foe([], { rule: 'mirror' })], ['claw'], { hp: 3 });
    last.enemies[0].block = 50;
    play(last, 0);
    expect(last).toMatchObject({ hp: 0, outcome: 'lost' });
  });

  it('数到 0 开炮；打出破绽，下一回合重新数', () => {
    const pattern = [[hit(6, 1)], [hit(6, 2)], [hit(6, 30)]];
    const b = setup([foe([], { rule: 'count', pattern, poise: 1 })], ['claw']);
    const count = () => countOf(b, b.enemies[0]);
    expect(count()).toBe(2);
    end(b);
    expect(count()).toBe(1);
    b.hand = [{ uid: 100, id: 'claw' }];
    play(b, 0);
    expect(b.enemies[0].broken).toBe(true);
    end(b);
    expect(count()).toBe(2);
    end(b);
    end(b);
    expect(count()).toBe(0);
    expect(b.enemies[0].actions[0].damage).toBe(30);
  });
});

describe('徽章', () => {
  it('勇气只加在每回合第一次攻击上', () => {
    const b = setup([foe([])], ['claw', 'claw'], { badges: ['courage'] });
    play(b, 0);
    play(b, 1);
    expect(b.enemies[0].hp).toBe(100 - 6 - 4 - 6);
    end(b);
    expect(b.struck).toBe(false);
  });

  it('友情多 1 点羁绊，诚实削 1 点韧性，知识多留一张', () => {
    const b = setup([foe([], { poise: 6 })], ['claw', 'claw', 'guard', 'guard'], {
      badges: ['friendship', 'honesty', 'knowledge'],
      bond: 3,
    });
    expect(b.bond).toBe(5);
    expect(b.enemies[0]).toMatchObject({ poise: 5, poiseMax: 5 });
    expect(defaultKeep(b)).toHaveLength(3);
    expect(end(b, [100, 101, 102, 103])).toBe(false);
    expect(end(b, [100, 101, 102])).toBe(true);
  });

  it('纯真让精准防御的护盾更厚，光明让进化后的下一张牌快一格', () => {
    const plain = setup([foe([hit(1, 0), hit(1, 1)])], ['guard']);
    const pure = setup([foe([hit(1, 0), hit(1, 1)])], ['guard'], { badges: ['purity'] });
    play(plain, 0);
    play(pure, 0);
    expect(pure.block - plain.block).toBe(2);
    const b = setup([foe([])], ['rock', 'rock'], { badges: ['light'] });
    evolve(b);
    expect(evolveCost(b)).toBe(5);
    const slow = cardTime(b, 'rock');
    play(b, 0);
    expect(cardTime(b, 'rock')).toBe(slow + 1);
  });

  it('希望把倒下的那一下留在 1 点生命，只有一次', () => {
    const b = setup([foe([hit(2, 90, { hits: 2 })])], [], { badges: ['hope'] });
    end(b);
    expect(b).toMatchObject({ hp: 1, outcome: 'ongoing', hope: false });
    end(b);
    expect(b.outcome).toBe('lost');
    const used = setup([foe([hit(2, 90)])], [], { badges: ['hope'], hope: false });
    end(used);
    expect(used.outcome).toBe('lost');
  });
});
