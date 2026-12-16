// 被动钩子、特性开关、费用与通用结算（伤害、抽牌、计数、击败触发）。
import { CARDS, ENEMIES, cardDefinition } from '../data';
import { PASSIVES, type HookCtx, type PassiveHooks } from '../hooks';
import { shuffle } from '../random';
import type { Battle, Card, CardDef, Enemy, Meta, Metric, Run } from '../types';

// —— 被动钩子发射 ——
// 平衡审核专用：临时关闭搭档／形态特性、继承与训练加成，用来计算卡牌本体分。
// 只在同步调用期间生效，不写入存档，正常游戏永远为 false。
export let traitsDisabled = false;
export function withoutTraits<T>(fn: () => T): T {
  const previous = traitsDisabled;
  traitsDisabled = true;
  try {
    return fn();
  } finally {
    traitsDisabled = previous;
  }
}
// 继承与训练加成只在成长期后生效；审核关闭特性时一并关闭。
export const grown = (r: Run) => r.stage > 0 && !traitsDisabled;
export const passiveList = (r: Run) =>
  (traitsDisabled ? [] : [...new Set([r.partner, r.form, r.branch])])
    .map((k) => PASSIVES[k!])
    .filter((h): h is PassiveHooks => !!h);
export const hasHook = (r: Run, key: keyof PassiveHooks) => passiveList(r).some((h) => h[key]);
export const fire = (r: Run, fn: (h: PassiveHooks, c: HookCtx) => void) => {
  const list = passiveList(r);
  if (!list.length) return;
  const b = r.battle;
  if (!b) return;
  const c = ctx(r, b);
  list.forEach((h) => fn(h, c));
};
export const sum = (r: Run, fn: (h: PassiveHooks, c: HookCtx) => number | undefined) => {
  const list = passiveList(r);
  if (!list.length) return 0;
  const b = r.battle;
  if (!b) return 0;
  const c = ctx(r, b);
  return list.reduce((t, h) => t + (fn(h, c) ?? 0), 0);
};
export const ctx = (r: Run, b: Battle, meta?: Meta): HookCtx => ({
  r,
  b,
  meta,
  log: (msg) => log(b, msg),
  draw: (n) => draw(r, n),
  count: (key) => count(r, key),
  hit: (e, amount, attack) => hit(r, e, amount, attack),
});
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
export function cardTarget(r: Run, d: CardDef, target?: string): Enemy | undefined {
  const enemies = r.battle?.enemies ?? [];
  const chosen = enemies.find((e) => e.uid === target && e.hp > 0) ?? enemies.find((e) => e.hp > 0);
  if (!chosen || d.kind !== 'attack' || d.all || ENEMIES[chosen.id].guard) return chosen;
  return enemies.find((e) => e.hp > 0 && e.uid !== chosen.uid && ENEMIES[e.id].guard) ?? chosen;
}
export const log = (b: Battle, s: string) => {
  b.log = [s, ...b.log].slice(0, 12);
};
export function draw(r: Run, n: number) {
  const b = r.battle;
  if (!b) return;
  for (let i = 0; i < n; i++) {
    if (!b.draw.length) {
      b.draw = shuffle(r, b.discard);
      b.discard = [];
    }
    const c = b.draw.pop();
    if (!c) break;
    if (b.hand.length < 8) b.hand.push(c);
    else b.discard.push(c);
  }
}
export function count(r: Run, key: Metric) {
  const b = r.battle;
  if (!b) return;
  const used = b.activity.counts[key] ?? 0;
  if (used >= 10) return;
  b.activity.counts[key] = used + 1;
  r.activity.counts[key] = (r.activity.counts[key] ?? 0) + 1;
}
export function burnKill(r: Run, e: Enemy) {
  const b = r.battle;
  if (b && e.hp <= 0 && e.burn > 0 && !b.countedKills.includes(e.uid)) {
    b.countedKills.push(e.uid);
    count(r, 'burnKills');
  }
}
// 击败触发：亡语（自爆／激励）；召唤者死亡后增援失控，每段伤害降低2但继续战斗。
export function deathTrigger(r: Run, e: Enemy) {
  const b = r.battle;
  if (!b || e.deathDone) return;
  e.deathDone = true;
  const def = ENEMIES[e.id];
  if (def.onDeath === 'explode') {
    const absorbed = Math.min(b.block, 8);
    b.block -= absorbed;
    const before = r.hp;
    r.hp = Math.max(0, r.hp - (8 - absorbed));
    b.feedback.push({ target: 'player', kind: 'damage', amount: before - r.hp });
    log(b, `${def.name} · 自爆 ${before - r.hp}`);
  }
  if (def.onDeath === 'rally') {
    b.enemies.filter((x) => x.hp > 0).forEach((x) => (x.strength += 2));
    log(b, `${def.name} · 激励同伴`);
  }
  for (const m of b.enemies)
    if (m.summonedBy === e.uid && m.hp > 0 && !m.rogue) {
      m.rogue = true;
      log(b, `${ENEMIES[m.id].name} 失去指挥，失控继续战斗（攻击伤害 -2）。`);
    }
  count(r, 'kills');
  fire(r, (h, c) => h.onKill?.(c, e));
}
export function hit(r: Run, e: Enemy, amount: number, attack = true, hitIndex?: number) {
  const b = r.battle;
  if (!b || e.hp <= 0) return;
  let damage = Math.max(0, amount);
  if (attack) {
    damage += b.strength + (b.burst > 0 ? 2 : 0);
    damage += sum(r, (h, c) => h.attackHitBonus?.(c, hitIndex));
    if (e.vulnerable) damage += e.vulnerable;
    if (r.training === 'attack' && grown(r)) damage += 1;
    if (r.relics.includes('cooler') && b.attacks < 3) damage++;
    b.attacks++;
    if (ENEMIES[e.id].style === 'evade' && e.opening) {
      damage = Math.floor(damage / 2);
      e.opening = false;
    }
  }
  const beforeBlock = e.block;
  const blocked = Math.min(e.block, damage);
  e.block -= blocked;
  if (e.id === 'machinedramon' && beforeBlock > 0 && e.block === 0) e.armorBroken = true;
  const actual = Math.min(e.hp, damage - blocked);
  e.hp -= actual;
  r.damageDealt += actual;
  e.stagger += actual;
  burnKill(r, e);
  b.feedback.push({ target: e.uid, kind: 'damage', amount: actual });
  if (e.hp <= 0) deathTrigger(r, e);
}
