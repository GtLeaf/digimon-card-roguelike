import { weightedOffers } from '../cardSkills';
import { CARDS, ENEMIES, RELICS } from '../data';
import {
  emptyActivity,
  syncRouteData,
  activityGains,
  relevantMetrics,
  hasEvolutionOpportunity,
} from '../evolution';
import { gainDevour } from '../hooks';
import { choose, rand, shuffle } from '../random';
import type { CardDef, MapNode, Meta, Run } from '../types';
import { draw, fire, grown, log } from './core';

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
// 资源系装置只在本局用得上时才进入发放池，避免抽到对牌组零价值的死物。
const RELIC_RELEVANCE: Record<string, (r: Run, deck: CardDef[]) => boolean> = {
  capacitor: (r, deck) =>
    r.partner === 'impmon' || deck.some((d) => d.devour || d.convert || d.special === 'devour'),
  magazine: (r, deck) =>
    r.partner === 'terriermon' || deck.some((d) => d.charge || d.special === 'cannon'),
  firebrand: (r, deck) => deck.some((d) => d.burn) || r.branch === 'megidra',
  compass: (r, deck) => deck.some((d) => d.mark) || r.branch === 'sakuya' || r.branch === 'kuzuha',
  fang: (_r, deck) => deck.some((d) => d.drain || d.drainRatio),
};
export function awardRelic(r: Run) {
  const available = Object.keys(RELICS).filter((id) => !r.relics.includes(id));
  if (!available.length) {
    r.gold += 35;
    return undefined;
  }
  const deck = r.deck.map((c) => CARDS[c.id]);
  const relevant = available.filter((id) => RELIC_RELEVANCE[id]?.(r, deck) ?? true);
  const id = choose(r, relevant.length ? relevant : available);
  r.relics.push(id);
  return id;
}
export function resolve(r: Run, meta: Meta) {
  if (r.hp <= 0) {
    r.hp = 0;
    r.screen = 'result';
    r.won = false;
    return;
  }
  const b = r.battle;
  if (!b || b.enemies.some((e) => e.hp > 0)) return;
  const node = r.currentNode;
  if (!node) return;
  const scans: { id: string; before: number; after: number }[] = [];
  for (const id of new Set(b.enemies.map((e) => e.id))) {
    if (!ENEMIES[id].scan) continue;
    const before = meta.scans[id] ?? 0;
    const after = Math.min(100, before + (node.kind === 'boss' ? 100 : 50));
    meta.scans[id] = after;
    scans.push({ id, before, after });
  }
  r.victories++;
  if (node.kind === 'boss') r.bosses++;
  const unlocks = syncRouteData(meta);
  r.kills += b.enemies.length;
  const gold = node.kind === 'boss' ? 65 : node.kind === 'elite' ? 45 : 24;
  r.gold += gold;
  if (r.relics.includes('memory')) {
    const before = r.hp;
    r.hp = Math.min(r.maxHp, r.hp + 3);
    if (r.hp > before) b.feedback.push({ target: 'player', kind: 'heal', amount: r.hp - before });
  }
  const relic = node.kind === 'elite' || node.kind === 'boss' ? awardRelic(r) : undefined;
  r.reward = {
    cards: weightedOffers(r, 3),
    gold,
    scans,
    relic,
    gains: activityGains(b.startActivity, r.activity, relevantMetrics(r)),
    unlocks,
  };
  r.screen = 'reward';
}
export function finishNode(r: Run) {
  if (r.currentNode && !r.path.includes(r.currentNode.id)) r.path.push(r.currentNode.id);
  r.row++;
  r.screen = 'map';
  r.battle = null;
  r.reward = null;
  r.currentNode = null;
  delete r.eventResolved;
}
export function afterReward(r: Run, meta: Meta) {
  if (r.currentNode?.kind === 'boss') {
    if (r.row === r.nodes.length - 1) {
      r.won = true;
      r.screen = 'result';
      meta.wins++;
      if (!r.path.includes(r.currentNode.id)) r.path.push(r.currentNode.id);
      return;
    }
    r.screen = hasEvolutionOpportunity(r) ? 'evolution' : 'blessing';
    r.evolutionReturn = 'node';
    return;
  }
  finishNode(r);
}
