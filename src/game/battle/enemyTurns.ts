import { ENEMIES } from '../data';
import { enemyPhase, expandedIntent } from '../enemyRules';
import { makeCard } from '../random';
import type { Battle, BattleNumber, Enemy, Intent, Meta, Run } from '../types';
import { burnKill, count, deathTrigger, draw, fire, grown, log } from './core';
import { resolve } from './flow';

function currentIntent(r: Run, e: Enemy): Intent {
  const b = r.battle;
  const turn = b?.turn ?? 1;
  const phase = enemyPhase(turn, e);
  const ch = Math.floor(r.row / r.chapterRows);
  const style = ENEMIES[e.id].style;
  let i: Intent = {
    name: '攻击',
    type: 'attack',
    damage: 6 + ch * 2,
    hits: 1,
    shield: 0,
    detail: '对搭档造成伤害。',
  };
  if (style === 'charge')
    i =
      phase === 1
        ? {
            name: '蓄力',
            type: 'buff',
            damage: 0,
            hits: 0,
            shield: 0,
            detail: '准备下一回合的重击。',
          }
        : {
            ...i,
            name: phase === 2 ? '重击' : '爪击',
            damage: phase === 2 ? 16 + ch * 3 : 7 + ch * 2,
          };
  if (style === 'shield')
    i =
      phase === 0
        ? {
            name: '充能护盾',
            type: 'block',
            damage: 0,
            hits: 0,
            shield: 8 + ch * 3,
            detail: '获得护盾，随后发动放电。',
          }
        : { ...i, name: '放电', damage: 8 + ch * 2 };
  if (style === 'jam' || style === 'spider')
    i =
      phase === 0
        ? {
            name: style === 'spider' ? '蛛网封锁' : '数据干扰',
            type: 'debuff',
            damage: 0,
            hits: 0,
            shield: 0,
            detail: `加入 ${style === 'spider' ? 2 : 1} 张数据故障牌到弃牌堆。`,
          }
        : { ...i, name: '侵蚀', damage: 7 + ch * 2 };
  if (style === 'buff')
    i =
      phase === 0
        ? {
            name: '鼓舞',
            type: 'buff',
            damage: 0,
            hits: 0,
            shield: 0,
            detail:
              e.id === 'replica' && e.summonedBy
                ? '所有存活敌人每段攻击伤害＋1，力量至多6；击败复制体可阻止后续鼓舞。'
                : '所有存活敌人每段攻击伤害＋2。',
            strength: e.id === 'replica' && e.summonedBy ? 1 : 2,
            ...(e.id === 'replica' && e.summonedBy ? { strengthCap: 6 } : {}),
          }
        : { ...i, name: '恶魔飞镖', damage: 5 + ch * 2 };
  if (style === 'evade')
    i = { ...i, name: '幽影攻击', damage: 7, detail: '本回合第一段受到的攻击伤害减半。' };
  if (style === 'rapid')
    i =
      phase === 2
        ? {
            name: '重新装填',
            type: 'block',
            damage: 0,
            hits: 0,
            shield: 6,
            detail: '重新装填弹药，并获得 6 护盾。',
          }
        : {
            ...i,
            name: '连续射击',
            damage: 3 + ch,
            hits: 2,
          };
  // 四拍总伤54：连射、压制射击、加农、装填；炮击回合的直接伤害可削弱加农。
  if (e.id === 'beelzebumon') {
    const cycle = enemyPhase(turn, e, 4),
      suppressed = e.stagger >= 18;
    i =
      cycle === 3
        ? {
            name: '重新装填',
            type: 'block',
            damage: 0,
            hits: 0,
            shield: 12,
            detail: '获得12护盾，本回合不攻击；装填后连射、压制射击、死亡加农依次循环。',
          }
        : (e.devour ?? 0) >= 2 || cycle === 2
          ? {
              name: '死亡加农',
              type: 'attack',
              damage: suppressed ? 14 : 21,
              hits: 1,
              shield: 0,
              detail: suppressed
                ? '炮击已受压制：基础伤害21降至14，仍会发射并清空噬能。'
                : `本回合造成18直接生命伤害（${e.stagger}/18），可将本次炮击基础伤害21降至14。攻击、引爆与支援等直接伤害计入；护盾吸收与灼烧持续伤害不计。发射后清空噬能。`,
            }
          : {
              name: cycle === 1 ? '压制射击' : '连续射击',
              type: 'attack',
              damage: cycle === 1 ? 5 : 6,
              hits: 3,
              shield: 0,
              detail:
                cycle === 1
                  ? '三连射击，并积攒1层噬能；下回合死亡加农基础伤害21，炮击当回合造成18直接生命伤害可削弱至14。'
                  : '三连射击，并积攒1层噬能；随后压制射击，再释放死亡加农。',
            };
  }
  if (style === 'chicken')
    i =
      phase === 0
        ? {
            name: '电荷储存',
            type: 'block',
            damage: 0,
            hits: 0,
            shield: 9,
            detail: '获得 9 护盾。',
          }
        : {
            ...i,
            name: phase === 1 ? '电荷反应' : '雷击',
            damage: phase === 1 ? 4 + (b?.played ?? 0) * 2 : 16,
            detail: phase === 1 ? '本回合每打出一张牌，本次攻击伤害＋2。' : '强力雷击。',
          };
  if (style === 'sword')
    i =
      phase === 1
        ? {
            name: '防御架势',
            type: 'block',
            damage: 0,
            hits: 0,
            shield: 14,
            detail: '获得 14 护盾。',
          }
        : { ...i, name: '连续斩击', damage: 6 + ch * 2, hits: 2 };
  if (style === 'core')
    i =
      phase === 0
        ? {
            name: '数据删除',
            type: 'debuff',
            damage: 0,
            hits: 0,
            shield: 0,
            detail: '加入 2 张故障牌，核心获得 8 护盾。',
          }
        : phase === 1
          ? { ...i, name: '侵蚀光束', damage: 9, hits: 2 }
          : { ...i, name: '终末脉冲', damage: 24 };
  if (e.id === 'devidramon' && phase === 2 && e.stagger >= 20)
    i = {
      name: '重击被打断',
      type: 'block',
      damage: 0,
      hits: 0,
      shield: 0,
      detail: '本回合已承受 20 点攻击伤害，重击被打断。',
    };
  i = expandedIntent(r, e) ?? i;
  // 软狂暴仅作用于首领本体。别西卜兽按整次行动预算分配，其余首领沿用逐段加伤。
  const enrage = enemyEnrage(r, e);
  if (i.type === 'attack') {
    i.damage = Math.max(
      0,
      Math.round(i.damage * (e.damageScale ?? 1)) +
        e.strength +
        (e.id === 'beelzebumon' ? enrage / i.hits : enrage) -
        e.weakened,
    );
    if (e.rogue && i.damage > 0) i.damage = Math.max(1, i.damage - 2);
  }
  return i;
}

// 别西卜兽返回每次行动的额外总伤（13～14回合＋3，15回合起＋6）；其余返回每段增伤。
export const enemyEnrage = (r: Run, e: Enemy) => {
  if (r.currentNode?.kind !== 'boss' || e.summonedTurn !== undefined) return 0;
  const elapsed = Math.max(0, (r.battle?.turn ?? 1) - 12);
  return e.id === 'beelzebumon'
    ? Math.min(6, Math.ceil(elapsed / 2) * 3)
    : Math.min(6, elapsed * 2);
};

// 预告在副本上按实际行动顺序推演；不改变随机状态、牌堆或日志。
// 已行动敌人的增益已包含在当前状态中，不能再次应用。
export function enemyIntents(r: Run): Map<string, Intent> {
  const b = r.battle;
  if (!b) return new Map();
  const simulated: Run = { ...r, battle: { ...b, enemies: b.enemies.map((e) => ({ ...e })) } };
  const next = simulated.battle!;
  const plans = new Map(b.enemies.map((e) => [e.uid, currentIntent(r, e)]));
  for (let index = b.enemyTurnIndex ?? 0; index < next.enemies.length; index++) {
    const e = next.enemies[index];
    if (e.hp <= 0) continue;
    if (e.summonedTurn === b.turn) {
      plans.set(e.uid, {
        name: '增援待机',
        type: 'block',
        damage: 0,
        hits: 0,
        shield: 0,
        detail: '入场当回合不行动，下回合开始行动。',
      });
      continue;
    }
    const plan = currentIntent(simulated, e);
    plans.set(e.uid, plan);
    const before = simulated.hp;
    if (plan.type === 'attack') applyEnemyAttack(simulated, e, plan);
    applyEnemyEffects(next, e, plan, before - simulated.hp);
  }
  return plans;
}

export function intent(r: Run, e: Enemy): Intent {
  return enemyIntents(r).get(e.uid) ?? currentIntent(r, e);
}

export function enemyCountdown(r: Run, e: Enemy): string | undefined {
  const turn = r.battle?.turn ?? 1;
  if (e.id === 'beelzebumon') {
    const phase = enemyPhase(turn, e, 4);
    if (phase === 3) return '装填窗口';
    return phase === 2 || (e.devour ?? 0) >= 2
      ? e.stagger >= 18
        ? '加农已压制'
        : `炮击压制 ${e.stagger}/18`
      : `加农还有${2 - phase}回合`;
  }
  if (e.id === 'belphemon') {
    const phase = enemyPhase(turn, e);
    return phase === 2 ? '本回合觉醒' : `觉醒还有${2 - phase}回合`;
  }
  if (e.id === 'core') {
    const phase = enemyPhase(turn, e, 4);
    return phase === 3 ? '脉冲就绪' : `脉冲还有${3 - phase}回合`;
  }
}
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

function applyEnemyAttack(r: Run, e: Enemy, i: Intent): BattleNumber[] {
  const b = r.battle!;
  const feedback: BattleNumber[] = [];
  for (let h = 0; h < i.hits; h++) {
    const absorbed = i.pierce ? 0 : Math.min(b.block, i.damage);
    b.block -= absorbed;
    const before = r.hp;
    r.hp = Math.max(0, r.hp - i.damage + absorbed);
    feedback.push({ target: 'player', kind: 'damage', amount: before - r.hp });
  }
  e.weakened = 0;
  return feedback;
}

// 实际结算与意图推演共用非攻击效果，避免增益、治疗、召唤各维护一套规则。
function applyEnemyEffects(b: Battle, e: Enemy, i: Intent, lifeDamage: number) {
  const feedback: BattleNumber[] = [],
    messages: string[] = [];
  if (i.type !== 'attack' && !i.heal && !i.summon)
    messages.push(`${ENEMIES[e.id].name} · ${i.name}`);
  if (!(e.id === 'machinedramon' && enemyPhase(b.turn, e) === 1)) e.block = 0;
  if (i.shield) e.block = i.shield;
  if (e.id === 'machinedramon' && enemyPhase(b.turn, e) === 0) e.armorBroken = false;
  if (e.id === 'beelzebumon') {
    const fired = i.name === '死亡加农';
    e.devour = fired || i.type === 'block' ? 0 : Math.min(2, (e.devour ?? 0) + 1);
    if (fired) messages.push('别西卜兽的噬能已倾泻一空。');
  }
  if (i.drain && lifeDamage > 0) {
    const healed = Math.min(i.drain, lifeDamage, e.maxHp - e.hp);
    e.hp += healed;
    if (healed) feedback.push({ target: e.uid, kind: 'heal', amount: healed });
  }
  if (i.heal) {
    const patient =
      i.healTarget === 'self'
        ? e
        : b.enemies.filter((x) => x.hp > 0).sort((a, c) => c.maxHp - c.hp - (a.maxHp - a.hp))[0];
    if (patient) {
      const healed = Math.min(i.heal, patient.maxHp - patient.hp);
      patient.hp += healed;
      if (healed) feedback.push({ target: patient.uid, kind: 'heal', amount: healed });
    }
    messages.push(`${ENEMIES[e.id].name} · ${i.name}`);
  }
  if (i.strength) {
    const recipients = i.strengthTarget === 'self' ? [e] : b.enemies.filter((x) => x.hp > 0);
    for (const x of recipients)
      x.strength = Math.max(
        x.strength,
        Math.min(i.strengthCap ?? Infinity, x.strength + i.strength),
      );
  }
  if (i.summon) {
    let spawned = 0;
    for (const id of i.summon) {
      if (b.enemies.filter((x) => x.hp > 0).length >= 3) break;
      b.enemies.push({
        uid: `${e.uid}-m${b.turn}-${b.enemies.length}`,
        id,
        hp: ENEMIES[id].hp,
        maxHp: ENEMIES[id].hp,
        block: 0,
        burn: 0,
        mark: 0,
        strength: 0,
        weakened: 0,
        opening: true,
        stagger: 0,
        summonedTurn: b.turn,
        summonedBy: e.uid,
      });
      spawned++;
    }
    e.summons = (e.summons ?? 0) + 1;
    messages.push(
      `${ENEMIES[e.id].name} · ${i.name}${spawned ? `：${spawned}只增援入场，下回合行动` : ''}`,
    );
  }
  return { feedback, messages };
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
