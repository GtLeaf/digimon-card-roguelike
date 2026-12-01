import { CARDS, needsTarget, cardDefinition, copyCandidates, MAX_COPIES_PER_TURN } from '../data';
import { devourCap, gainDevour } from '../hooks';
import { makeCard, rand } from '../random';
import type { Card, CardDef, Enemy, Meta, Run } from '../types';
import {
  cardTarget,
  count,
  draw,
  fire,
  grown,
  hasHook,
  hit,
  log,
  sum,
  traitsDisabled,
} from './core';
import { resolve } from './flow';

export function cardCost(c: Card): number {
  return cardDefinition(c).cost;
}
// 斗牛士兽 · 觉醒被动：每回合第二张攻击牌不消耗行动力。
export function playCost(r: Run | null | undefined, c: Card): number {
  const b = r?.battle;
  if (
    b &&
    !traitsDisabled &&
    r!.form === 'matadormonAwakened' &&
    CARDS[c.id].kind === 'attack' &&
    b.attackPlays === 1
  )
    return 0;
  return cardCost(c);
}

function spendDevour(r: Run, cap: number) {
  const b = r.battle;
  if (!b) return 0;
  const spent = Math.min(b.devour, cap);
  for (let i = 0; i < spent; i++) count(r, 'devourSpent');
  b.devour -= spent;
  return spent;
}
function consumeAndTrackCard(r: Run, c: Card, d: CardDef, index: number, cost: number) {
  const b = r.battle!;
  b.energy -= cost;
  b.hand.splice(index, 1);
  if (d.kind === 'attack') {
    count(r, 'attacks');
    b.attackPlays++;
  }
  if (d.kind === 'skill' || d.kind === 'power') count(r, 'skills');
  if (d.burn || d.special === 'detonate' || d.burnShield || d.burnDouble) count(r, 'fire');
  if (c.copied) count(r, 'copies');
  if (!c.copied) {
    const series = d.series ?? d.id;
    const used = b.activity.cards[series] ?? 0;
    if (used < 3) {
      b.activity.cards[series] = used + 1;
      r.activity.cards[series] = (r.activity.cards[series] ?? 0) + 1;
    }
  }
  b.played++;
  if (d.kind === 'skill' || d.kind === 'power') b.skillsPlayed++;
  if ((d.kind === 'skill' || d.kind === 'power') && b.skillsPlayed === 2) count(r, 'combos');
  if (b.syncThisTurn < 3) {
    b.sync = Math.min(6, b.sync + 1);
    b.syncThisTurn++;
  }
  log(b, `${d.name}${c.upgraded ? '＋' : ''}`);
}
interface SelfCostResult {
  deadBefore: number;
  refund: number;
}
function applySelfCost(r: Run, meta: Meta, c: Card, d: CardDef): SelfCostResult | null {
  const b = r.battle!;
  const result: SelfCostResult = {
    deadBefore: d.refundSelfCostOnKill ? b.enemies.filter((e) => e.hp <= 0).length : 0,
    refund: 0,
  };
  if (d.special !== 'sacrifice') return result;
  const before = r.hp;
  r.hp = Math.max(0, r.hp - 3);
  if (d.refundSelfCostOnKill) result.refund = before - r.hp;
  b.feedback.push({ target: 'player', kind: 'damage', amount: before - r.hp });
  count(r, 'selfCosts');
  if (!b.selfCostThisTurn) {
    fire(r, (h, cx) => h.onFirstSelfCost?.(cx));
    b.selfCostThisTurn = true;
  }
  if (!r.hp) {
    b.exhaust.push(c);
    resolve(r, meta);
    return null;
  }
  return result;
}
function applyPlayerResources(r: Run, d: CardDef) {
  const b = r.battle!;
  if (d.shield) {
    count(r, 'defenses');
    let shield = d.shield;
    if (!b.defended) {
      if (r.blessing === 'guard') shield += 3;
      shield += sum(r, (h, cx) => h.firstDefenseShield?.(cx));
      if (r.inherit === 'ward' && grown(r)) shield += 2;
      fire(r, (h, cx) => h.onFirstDefense?.(cx));
      b.defended = true;
    }
    if (d.devourShield) shield += spendDevour(r, 3) * d.devourShield;
    b.block += shield;
  }
  if (d.heal && r.hp < r.maxHp) {
    const before = r.hp;
    r.hp = Math.min(r.maxHp, r.hp + d.heal);
    b.feedback.push({ target: 'player', kind: 'heal', amount: r.hp - before });
    count(r, 'heals');
  }
  if (d.devourHeal && r.hp < r.maxHp) {
    const spent = spendDevour(r, 3);
    if (spent) {
      const before = r.hp;
      r.hp = Math.min(r.maxHp, r.hp + spent * d.devourHeal);
      b.feedback.push({ target: 'player', kind: 'heal', amount: r.hp - before });
    }
  }
  if (d.energy) b.energy += d.energy;
  if (d.strength) b.strength += d.strength;
  if (d.charge) {
    b.charge += d.charge;
    count(r, 'charges');
  }
  if (d.devour) gainDevour(b, d.devour);
  if (d.special === 'devouraura') {
    b.devourCapBonus += 2;
    const gain = d.devourAuraGain ?? 2;
    gainDevour(b, gain);
    log(b, `噬能光环 · 噬能上限＋2，噬能 ＋${gain}（当前 ${b.devour}）`);
  }
}
function applyUtilityEffects(r: Run, d: CardDef, original?: Card) {
  const b = r.battle!;
  if (d.special === 'copy' && original && b.hand.length < 8) {
    b.copyUses++;
    b.hand.push({ ...makeCard(r, original.id, original.upgraded, true), copied: true });
  }
  if (d.special === 'purge') {
    const faults = b.hand.filter((x) => CARDS[x.id].kind === 'status');
    b.hand = b.hand.filter((x) => CARDS[x.id].kind !== 'status');
    b.exhaust.push(...faults);
  }
  if (d.special === 'spinstep' && b.attackPlays > 0) {
    b.energy++;
    log(b, '谢幕回旋 · 行动力＋1');
  }
  if (d.windupHits) {
    const n = d.windupHits;
    b.nextAttackHits += n;
    log(b, `${d.name} · 本回合下一张攻击牌段数＋${n}`);
  }
  if (d.nextAttackBonus) {
    b.nextAttackBonus += d.nextAttackBonus;
    log(b, `${d.name} · 本回合下一张攻击牌总伤害＋${d.nextAttackBonus}（只加一次）`);
  }
  if (d.special === 'izuna' && b.skillsPlayed >= 2) {
    draw(r, 1);
    log(b, '式神·饭纲 · 式神呼应，再抽 1 张牌');
  }
}
function resolveCardHit(
  r: Run,
  e: Enemy,
  d: CardDef,
  baseDamage: number,
  extraDamage: number,
  tacticalBonus: number,
  pursuit: number,
  hitIndex: number,
) {
  hit(
    r,
    e,
    baseDamage +
      extraDamage +
      tacticalBonus +
      pursuit +
      sum(r, (hx, cx) => hx.hitBonusVsWeakened?.(cx, e, d)) +
      (e.burn > 0 ? (d.burningBonus ?? 0) : 0) +
      (d.executeBonus && e.hp * 2 < e.maxHp ? d.executeBonus : 0),
    true,
    hitIndex,
  );
}
export function playCard(r: Run, meta: Meta, uid: string, target?: string, copyUid?: string) {
  const b = r.battle;
  if (!b) return;
  const index = b.hand.findIndex((c) => c.uid === uid);
  if (index < 0) return;
  const c = b.hand[index],
    d = cardDefinition(c);
  const cost = playCost(r, c);
  if (cost > b.energy) return;
  const copies = d.special === 'copy' ? copyCandidates(b.hand, uid) : [];
  const original = d.copyChoice ? copies.find((card) => card.uid === copyUid) : copies[0];
  if (d.special === 'copy' && b.copyUses >= MAX_COPIES_PER_TURN) return;
  if (d.copyChoice && !original) return;
  const chosen = cardTarget(r, d, target);
  if (needsTarget(d) && !chosen) return;
  consumeAndTrackCard(r, c, d, index, cost);

  let tacticalBonus = d.kind === 'attack' && d.damage ? b.nextAttackBonus : 0;
  if (tacticalBonus) b.nextAttackBonus = 0;
  // 风压推进：本回合下一张攻击牌增加段数，使用后消耗。
  const windupSpent = d.kind === 'attack' && d.damage ? b.nextAttackHits : 0;
  if (windupSpent) b.nextAttackHits = 0;
  // 深渊龙枪：本回合此前已自损过则追加伤害（先于本牌的自损结算判定）。
  const priorSelfCost = b.selfCostThisTurn;
  // 自损返还：记录出牌前已阵亡敌人数与实际自损量，结算后若新增击杀则返还。
  const selfCost = applySelfCost(r, meta, c, d);
  if (!selfCost) return;
  applyPlayerResources(r, d);
  applyUtilityEffects(r, d, original);
  let bonus = b.charge > 0 ? (d.chargedDamage ?? 0) : 0;
  if (d.special === 'shieldhit') bonus += Math.floor(b.block / (d.shieldDiv ?? 2));
  if (d.shieldSpend) {
    bonus += b.block * d.shieldSpend;
    b.block = 0;
  }
  // 深渊龙枪：本回合此前已自损过则追加伤害。
  if (d.selfCostBonus && priorSelfCost) bonus += d.selfCostBonus;
  // 致命穿刺：本回合第二张及以后的攻击牌伤害翻倍。
  if (d.multiAttackDouble && d.kind === 'attack' && b.attackPlays >= 2) bonus += d.damage ?? 0;
  if (d.special === 'cannon') {
    if (b.charge > 0) {
      count(r, 'cannonShots');
      if (!b.cannonGuardUsed && hasHook(r, 'onCannonCharge')) {
        fire(r, (h, cx) => h.onCannonCharge?.(cx));
        b.cannonGuardUsed = true;
      }
    }
    bonus += b.charge * (d.chargeMultiplier ?? 4);
    b.charge = 0;
  }
  if (d.special === 'devour')
    bonus +=
      spendDevour(r, d.devourAll ? devourCap(b) : 3) *
      ((d.devourPower ?? 4) + sum(r, (h, cx) => h.devourPowerBonus?.(cx)));
  // 恶梦冲击波：消耗全部噬能，每 N 层换 1 力量。
  if (d.devourStrength) {
    const spent = spendDevour(r, devourCap(b));
    const gain = Math.floor(spent / d.devourStrength);
    b.strength += gain;
    log(b, `${d.name} · 消耗 ${spent} 噬能，力量 ＋${gain}`);
  }
  // 巨型导弹：消耗至多 N 层蓄能，每层使每段伤害 +1（只取所需层数，不清空蓄能）。
  let chargeSegSpent = 0;
  if (d.chargeSeg && b.charge > 0) {
    chargeSegSpent = Math.min(b.charge, d.chargeSeg);
    b.charge -= chargeSegSpent;
  }
  const targets = d.all ? b.enemies.filter((e) => e.hp > 0) : chosen ? [chosen] : [];
  const beforeDamage = r.damageDealt;
  let appliedBurn = false,
    appliedMark = false,
    appliedWeak = false,
    detonated = false,
    consumedMark = false;
  const devourWeakSpent = d.devourWeak ? spendDevour(r, 3) : 0;
  // 疾风加农：消耗噬能换额外攻击段数（一次性消耗，对全目标生效）。
  const devourHitsLayers = d.devourHits ? spendDevour(r, d.devourHitsCap ?? 3) : 0;
  const devourHitsSpent = devourHitsLayers * (d.devourHits ?? 0);
  // 贝利亚吸血魔兽被动「消耗噬能每层＋2 伤害」同样覆盖噬能换段：
  // 换段的层数不直接加伤，折算为首段额外伤害（devourPowerBonus 通用钩子，其他路线为 0）。
  if (devourHitsLayers)
    tacticalBonus += devourHitsLayers * sum(r, (h, cx) => h.devourPowerBonus?.(cx));
  // 噬能侵蚀：噬能满 3 层才消耗并足额施加易伤，不足则不消耗、保底施加 1 层。
  const devourVulnSpent = d.devourVuln && b.devour >= 3 ? spendDevour(r, 3) : 0;
  const vulnGain = d.devourVuln
    ? devourVulnSpent
      ? d.devourVuln
      : (d.devourVulnFallback ?? 1)
    : 0;
  const burnBonus =
    !b.burned && d.burn
      ? sum(r, (h, cx) => h.firstBurnBonus?.(cx)) +
        (r.inherit === 'ember' && grown(r) ? 1 : 0) +
        (r.relics.includes('firebrand') ? 1 : 0)
      : 0;
  const followup = (e: Enemy) => {
    if (
      traitsDisabled ||
      r.form !== 'growlmon' ||
      d.kind !== 'attack' ||
      !d.damage ||
      e.burn <= 0 ||
      b.burnFollowupUsed
    )
      return 0;
    b.burnFollowupUsed = true;
    return 2;
  };
  if (d.scatter) {
    const struck = new Set<Enemy>();
    // 散射攻击：第 1 段锁定所选目标，其余段从存活敌人中随机索敌。
    // 逐段独立调用 hit()，每段产生独立伤害反馈，前端按段播放攻击动画。
    const totalSegs = (d.hits ?? 1) + devourHitsSpent + windupSpent;
    const segBase = (d.damage ?? 0) + chargeSegSpent + bonus;
    for (let h = 0; h < totalSegs; h++) {
      const alive = b.enemies.filter((e) => e.hp > 0);
      if (!alive.length) break;
      const t =
        h === 0 && chosen && chosen.hp > 0 ? chosen : alive[Math.floor(rand(r) * alive.length)];
      const hpBefore = t.hp;
      resolveCardHit(r, t, d, segBase, 0, h === 0 ? tacticalBonus : 0, followup(t), h);
      if (t.hp < hpBefore) struck.add(t);
    }
    if (d.kind === 'attack')
      for (const e of struck) e.effectiveAttacks = (e.effectiveAttacks ?? 0) + 1;
    tacticalBonus = 0;
  }
  for (const e of d.scatter ? [] : targets) {
    const hpBefore = e.hp;
    let pursuit = followup(e);
    let extra = bonus;
    if (d.special === 'detonate') {
      extra += e.burn * 3;
      if (e.burn > 0) detonated = true;
      e.burn = 0;
    }
    // 末日审判：灼烧追加伤害但不消耗灼烧层数。
    if (d.special === 'pyre') extra += e.burn * (d.burnPower ?? 3);
    if (d.burnShield && e.burn > 0) {
      const gain = e.burn * d.burnShield;
      b.block += gain;
      log(b, `${d.name} · 消耗 ${e.burn} 灼烧，护盾 ＋${gain}`);
      detonated = true;
      e.burn = 0;
    }
    if (d.special === 'lure' && e.weakened > 0) extra += 4;
    if (d.special === 'markburst') {
      extra += e.mark * (d.markPower ?? 5);
      if (e.mark > 0) consumedMark = true;
      if (e.mark > 0) b.markBurstThisTurn = true;
      if (e.mark > 0 && !b.marked) {
        fire(r, (h, cx) => h.onFirstMarkBurst?.(cx));
        b.marked = true;
      }
      e.mark = 0;
    }
    if (d.damage)
      for (let h = 0; h < (d.hits ?? 1) + devourHitsSpent + windupSpent && e.hp > 0; h++) {
        resolveCardHit(r, e, d, d.damage + chargeSegSpent, extra, tacticalBonus, pursuit, h);
        tacticalBonus = 0;
        pursuit = 0;
      }
    if (d.kind === 'attack' && e.hp < hpBefore) e.effectiveAttacks = (e.effectiveAttacks ?? 0) + 1;
    if (e.hp > 0) {
      if (d.burnDouble && e.burn > 0) {
        const before = e.burn;
        e.burn *= 2;
        appliedBurn = true;
        log(b, `${d.name} · 灼烧 ${before} → ${e.burn}`);
      }
      if (d.burn) {
        e.burn += d.burn + burnBonus;
        appliedBurn = true;
      }
      if (d.mark) {
        appliedMark = true;
        e.mark +=
          d.mark +
          // 神乐铃：本回合已消耗过符印则加量施加。
          (d.burstMarkBonus && b.markBurstThisTurn ? d.burstMarkBonus : 0) +
          (r.inherit === 'seal' && grown(r) && b.played === 1 ? 1 : 0) +
          (!b.markedThisTurn && r.relics.includes('compass') ? 1 : 0) +
          sum(r, (h, cx) => h.markBonus?.(cx));
      }
      if (d.weak || devourWeakSpent) {
        e.weakened +=
          (d.weak ?? 0) + devourWeakSpent + (d.weak ? sum(r, (h, cx) => h.weakBonus?.(cx)) : 0);
        appliedWeak = true;
      }
      if (vulnGain) e.vulnerable = (e.vulnerable ?? 0) + vulnGain;
    }
  }
  // 风压推进：加成后的攻击牌达到至少 4 段则抽 1 张。
  const totalHits = (d.hits ?? 1) + devourHitsSpent + windupSpent;
  if (windupSpent && totalHits >= 4) draw(r, 1);
  // 暴食掠宴：此牌击败敌人获得噬能并抽牌。
  if ((d.killDevour || d.killDraw) && targets.some((e) => e.hp <= 0)) {
    if (d.killDevour) {
      gainDevour(b, d.killDevour);
      log(b, `${d.name} · 击败敌人，噬能 ＋${d.killDevour}`);
    }
    if (d.killDraw) draw(r, d.killDraw);
  }
  // 自损返还：本牌新增击杀则返还本牌的自损生命。
  if (selfCost.refund && b.enemies.filter((e) => e.hp <= 0).length > selfCost.deadBefore) {
    const before = r.hp;
    r.hp = Math.min(r.maxHp, r.hp + selfCost.refund);
    if (r.hp > before) b.feedback.push({ target: 'player', kind: 'heal', amount: r.hp - before });
    log(b, `${d.name} · 击败敌人，返还自损生命`);
  }
  if (appliedMark) {
    count(r, 'marks');
    b.markedThisTurn = true;
    fire(r, (h, cx) => h.onMarkApplied?.(cx));
  }
  if (appliedWeak) {
    count(r, 'weakens');
    if (!b.weakenedThisTurn) {
      fire(r, (h, cx) => h.onFirstWeak?.(cx));
      b.weakenedThisTurn = true;
    }
  }
  if (detonated) count(r, 'detonations');
  if (consumedMark) count(r, 'markBursts');
  // 内建转化：按本牌实际造成的生命伤害折算噬能，单次出牌至多 2 层。
  if (d.convert) {
    const gain = Math.min(2, Math.floor((r.damageDealt - beforeDamage) / d.convert));
    if (gain > 0) {
      gainDevour(b, gain);
      log(b, `噬能 ＋${gain}（转化 · 当前 ${b.devour}）`);
    }
  }
  if (
    (d.drain || d.drainRatio) &&
    (!d.drainRequiresSelfCost || priorSelfCost) &&
    r.damageDealt > beforeDamage &&
    r.hp < r.maxHp
  ) {
    const before = r.hp;
    // 比例吸血：按本牌实际生命伤害折算；固定吸血维持原值。
    const drainAmount = d.drainRatio
      ? Math.floor((r.damageDealt - beforeDamage) / d.drainRatio)
      : d.drain!;
    r.hp = Math.min(
      r.maxHp,
      r.hp +
        drainAmount +
        sum(r, (h, cx) => h.drainBonus?.(cx)) +
        (r.relics.includes('fang') ? 1 : 0),
    );
    b.feedback.push({ target: 'player', kind: 'heal', amount: r.hp - before });
    count(r, 'heals');
  }
  if (d.kind === 'skill' || d.kind === 'power')
    fire(r, (h, cx) => h.onSkillPlayed?.(cx, b.skillsPlayed));
  if (appliedBurn && !b.burned) {
    fire(r, (h, cx) => h.onFirstBurn?.(cx));
    if (r.relics.includes('firewall')) b.block += 3;
    b.burned = true;
  }
  if (d.kind === 'attack') fire(r, (h, cx) => h.onAttackPlayed?.(cx, b.attackPlays));
  if (d.draw) draw(r, d.draw);
  if (r.inherit === 'flow' && grown(r) && b.played === 1 && d.kind === 'skill') b.block += 2;
  if (d.exhaust || c.copied || c.temporary) b.exhaust.push(c);
  else b.discard.push(c);
  resolve(r, meta);
}
