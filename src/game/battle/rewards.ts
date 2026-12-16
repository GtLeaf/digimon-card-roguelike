// 战斗结束：装置发放、胜负判定、节点完成与奖励后续。
import { weightedOffers } from '../cardSkills';
import { CARDS, ENEMIES, RELICS } from '../data';
import {
  syncRouteData,
  activityGains,
  relevantMetrics,
  hasEvolutionOpportunity,
} from '../evolution';
import { choose } from '../random';
import type { CardDef, Meta, Run } from '../types';

// 资源系装置只在本局用得上时才进入发放池，避免抽到对牌组零价值的死物。
export const RELIC_RELEVANCE: Record<string, (r: Run, deck: CardDef[]) => boolean> = {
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
