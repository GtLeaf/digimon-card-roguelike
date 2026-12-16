// 敌人回合：逐个行动、回合结束与玩家回合切换。
import { ENEMIES } from '../data';
import { makeCard } from '../random';
import type { Meta, Run } from '../types';
import { grown, fire, log, draw, count, burnKill, deathTrigger } from './core';
import { currentIntent, applyEnemyAttack, applyEnemyEffects } from './enemyIntent';
import { resolve } from './rewards';

export function beginEnemyTurn(r: Run) {
  const b = r.battle;
  if (!b || b.enemyTurnIndex !== null) return;
  if (b.played >= 5) count(r, 'bigTurns');
  b.discard.push(...b.hand.filter((c) => !c.temporary));
  b.exhaust.push(...b.hand.filter((c) => c.temporary));
  b.hand = [];
  b.enemyTurnIndex = 0;
}
export function enemyStep(r: Run, meta: Meta) {
  const b = r.battle;
  if (!b || b.enemyTurnIndex === null || b.enemyTurnIndex >= b.enemies.length) return;
  const e = b.enemies[b.enemyTurnIndex++];
  if (e.hp <= 0 || e.summonedTurn === b.turn) return;
  const i = currentIntent(r, e);
  const playerHpBefore = r.hp;
  if (i.type === 'attack') {
    b.feedback.push(...applyEnemyAttack(r, e, i));
    log(b, `${ENEMIES[e.id].name} · ${i.name} ${i.damage}${i.hits > 1 ? `×${i.hits}` : ''}`);
  }
  const effects = applyEnemyEffects(b, e, i, playerHpBefore - r.hp);
  b.feedback.push(...effects.feedback);
  for (const message of effects.messages) log(b, message);
  if (i.type === 'debuff') {
    const n = i.jam ?? (['spider', 'core'].includes(ENEMIES[e.id].style) ? 2 : 1);
    for (let j = 0; j < n; j++) b.discard.push(makeCard(r, 'fault', false, true));
  }
  if (r.hp <= 0) resolve(r, meta);
}
export function finishEnemyTurn(r: Run, meta: Meta) {
  const b = r.battle;
  if (!b || b.enemyTurnIndex === null || b.enemyTurnIndex < b.enemies.length) return;
  b.enemyTurnIndex = null;
  for (const e of b.enemies) {
    if (e.hp <= 0) continue;
    if (e.vulnerable) e.vulnerable = Math.max(0, e.vulnerable - 1);
    if (!e.burn) continue;
    const damage = Math.min(e.hp, e.burn);
    e.hp -= damage;
    r.damageDealt += damage;
    b.feedback.push({ target: e.uid, kind: 'damage', amount: damage });
    burnKill(r, e);
    if (e.hp <= 0) deathTrigger(r, e);
    e.burn = Math.max(0, e.burn - 1);
  }
  resolve(r, meta);
  if (r.screen !== 'battle') return;
  b.turn++;
  if (r.currentNode?.kind === 'boss' && b.turn === 13)
    log(
      b,
      r.currentNode.enemies.includes('beelzebumon')
        ? '别西卜兽进入狂暴：每次攻击行动总伤害＋3，第15回合起＋6；连射平均分配。'
        : '敌方进入狂暴：每段攻击伤害每回合＋2（至多＋6）。',
    );
  b.energy = 3;
  b.block =
    (r.relics.includes('armor') ? 3 : 0) +
    (r.training === 'defense' && grown(r) ? 3 : 0) +
    (r.bonuses.includes('holyward') ? 2 : 0);
  b.selfCostThisTurn = false;
  b.syncThisTurn = 0;
  b.played = 0;
  b.skillsPlayed = 0;
  b.attacks = 0;
  b.attackPlays = 0;
  b.nextAttackBonus = 0;
  b.nextAttackHits = 0;
  b.cannonGuardUsed = false;
  b.copyUses = 0;
  b.burnFollowupUsed = false;
  b.burned = false;
  b.marked = false;
  b.defended = false;
  b.weakenedThisTurn = false;
  b.markedThisTurn = false;
  b.markBurstThisTurn = false;
  fire(r, (h, c) => h.onTurnStart?.(c));
  b.burst = Math.max(0, b.burst - 1);
  for (const e of b.enemies) {
    e.opening = true;
    e.stagger = 0;
    e.effectiveAttacks = 0;
  }
  draw(r, 5);
  log(b, `第 ${b.turn} 回合 · 行动力已恢复`);
}
export function endTurn(r: Run, meta: Meta) {
  const b = r.battle;
  if (!b || b.enemyTurnIndex !== null) return;
  beginEnemyTurn(r);
  while (r.screen === 'battle' && b.enemyTurnIndex !== null && b.enemyTurnIndex < b.enemies.length)
    enemyStep(r, meta);
  if (r.screen === 'battle') finishEnemyTurn(r, meta);
}
