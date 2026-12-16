// 恢复磁盘、伙伴支援与同步爆发。
import { BRANCHES, CARDS, ENEMIES } from '../data';
import { EVOLUTIONS } from '../evolution';
import { makeCard } from '../random';
import type { Meta, Run } from '../types';
import { log, draw, count, hit } from './core';
import { resolve } from './rewards';

export function applyPotion(r: Run) {
  r.potions--;
  const before = r.hp;
  r.hp = Math.min(r.maxHp, r.hp + 18);
  count(r, 'heals');
  if (r.battle) {
    r.battle.feedback.push({ target: 'player', kind: 'heal', amount: r.hp - before });
    log(r.battle, `恢复磁盘 · 回复 ${r.hp - before} 生命`);
  }
}
export function applySupport(r: Run, meta: Meta, targetUid?: string) {
  const b = r.battle;
  if (!b) return;
  const target =
    b.enemies.find((e) => e.uid === targetUid && e.hp > 0) ?? b.enemies.find((e) => e.hp > 0);
  b.supportUsed = true;
  const sup = r.support;
  if (sup === 'default') r.supportSpent = true;
  if (sup === 'mushmon' && target) {
    target.weakened += 2;
    count(r, 'weakens');
  } else if (sup === 'picodevimon' && target) hit(r, target, 8, false);
  else if (sup === 'hagurumon') b.block += 10;
  else if (sup === 'impmon' && target)
    hit(r, target, target.hp * 2 <= target.maxHp ? 14 : 8, false);
  else if (sup === 'leomon') {
    for (const e of b.enemies) if (e.hp > 0) e.weakened += 2;
    count(r, 'weakens');
  } else if (sup === 'andromon') b.block += 12;
  else if (sup === 'gotsumon') {
    b.charge += 2;
    count(r, 'charges');
  } else if (sup === 'betamon') draw(r, 2);
  else if (sup === 'lopmon') {
    const f = b.hand.find((c) => CARDS[c.id].kind === 'status');
    if (f) {
      b.hand.splice(b.hand.indexOf(f), 1);
      b.exhaust.push(f);
    } else {
      const before = r.hp;
      r.hp = Math.min(r.maxHp, r.hp + 6);
      if (r.hp > before) count(r, 'heals');
    }
  } else b.block += 8;
  log(b, `${ENEMIES[sup]?.name ?? '应急防御程序'} · 支援已抵达`);
  resolve(r, meta);
}
export function applyBurst(r: Run) {
  const b = r.battle;
  if (!b) return;
  // 分支形态用分支必杀牌；止步觉醒（如觉醒斗牛士兽）用自己的招牌牌。
  const signatureId = r.branch
    ? BRANCHES[r.branch].cards[0]
    : EVOLUTIONS[r.form]?.endpoint
      ? EVOLUTIONS[r.form].cards[0]
      : undefined;
  if (!signatureId) return;
  if (b.sync >= 6 && !b.burstUsed) {
    b.sync -= 6;
    b.burstUsed = true;
    b.burst = 3;
    const signature = makeCard(r, signatureId, true, true);
    if (b.hand.length < 8) b.hand.push(signature);
    else b.draw.push(signature);
    log(b, '同步爆发！本回合起三回合攻击每段＋2，获得强化必杀牌。');
  }
}
