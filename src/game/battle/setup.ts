// 开战：生成敌人、开场被动与初始抽牌。
import { ENEMIES } from '../data';
import { emptyActivity } from '../evolution';
import { gainDevour } from '../hooks';
import { rand, shuffle } from '../random';
import type { MapNode, Run } from '../types';
import { grown, fire, log, draw } from './core';

export function beginBattle(r: Run, node: MapNode) {
  const ch = Math.floor(r.row / r.chapterRows);
  const boss = node.kind === 'boss';
  const scaled = (id: string, index: number) => {
    const hp = Math.ceil(
      ENEMIES[id].hp * (node.enemyModifiers?.[index]?.hpScale ?? 1) * (boss ? 1 : 1 + 0.08 * ch),
    );
    return { hp, maxHp: hp, block: boss ? 0 : 2 * ch, strength: Math.max(0, ch - (boss ? 3 : 2)) };
  };
  r.battle = {
    activity: emptyActivity(),
    startActivity: structuredClone(r.activity),
    selfCostThisTurn: false,
    countedKills: [],
    enemies: node.enemies.map((id, index) => {
      const s = scaled(id, index);
      return {
        uid: `${node.id}-e${index}`,
        id,
        hp: s.hp,
        maxHp: s.maxHp,
        block: s.block,
        burn: 0,
        mark: 0,
        strength: s.strength,
        weakened: 0,
        opening: true,
        stagger: 0,
        devour: 0,
        ...(node.enemyModifiers?.[index]?.phaseOffset !== undefined
          ? { phaseOffset: node.enemyModifiers[index].phaseOffset }
          : {}),
        ...(node.enemyModifiers?.[index]?.damageScale !== undefined
          ? { damageScale: node.enemyModifiers[index].damageScale }
          : {}),
      };
    }),
    hand: [],
    draw: shuffle(r, r.deck),
    discard: [],
    exhaust: [],
    turn: 1,
    enemyTurnIndex: null,
    energy: 3 + (r.relics.includes('battery') ? 1 : 0),
    block: r.relics.includes('armor') ? 3 : 0,
    sync: r.blessing === 'bond' ? 2 : 0,
    syncThisTurn: 0,
    burst: 0,
    burstUsed: false,
    supportUsed: r.support === 'default' && r.supportSpent,
    strength: 0,
    charge: 0,
    played: 0,
    skillsPlayed: 0,
    attacks: 0,
    attackPlays: 0,
    nextAttackBonus: 0,
    nextAttackHits: 0,
    cannonGuardUsed: false,
    copyUses: 0,
    burnFollowupUsed: false,
    burned: false,
    marked: false,
    defended: false,
    weakenedThisTurn: false,
    markedThisTurn: false,
    markBurstThisTurn: false,
    devour: 0,
    devourCapBonus: 0,
    log: ['连接建立。先观察敌人的行动意图。'],
    feedback: [],
  };
  // 进化获得的新卡洗入抽牌堆前半段（抽牌从堆尾 pop，牌堆顶在数组末端），确保进化后尽快上手
  if (r.spotlight?.length) {
    const drawPile = r.battle.draw;
    for (const uid of r.spotlight) {
      const idx = drawPile.findIndex((c) => c.uid === uid);
      if (idx < 0) continue;
      const [c] = drawPile.splice(idx, 1);
      const front = Math.ceil((drawPile.length + 1) / 2);
      const p = Math.floor(rand(r) * front); // 抽牌顺序中的位置：0 = 牌堆顶
      drawPile.splice(drawPile.length - p, 0, c);
    }
    r.spotlight = [];
  }
  const b = r.battle;
  fire(r, (h, c) => h.battleStart?.(c));
  if (r.relics.includes('capacitor')) {
    gainDevour(b, 1);
    log(b, `噬能电容器 · 噬能 ＋1（当前 ${b.devour}）`);
  }
  if (r.relics.includes('magazine')) {
    b.charge++;
    log(b, '过载弹匣 · 蓄能 ＋1');
  }
  if (r.training === 'defense' && grown(r)) b.block += 3;
  if (r.bonuses.includes('holyward')) b.block += 2;
  draw(r, 5 + (r.relics.includes('reader') ? 1 : 0) + (r.bonuses.includes('ritual') ? 1 : 0));
  r.screen = 'battle';
}
