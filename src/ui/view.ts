// 界面用的只读推导：出牌预览、卡面摘要、文字说明、图鉴怎么摆、每个形态开放哪些牌。不修改战斗状态。
import {
  affords,
  applyAction,
  barred,
  braveBonus,
  canEvolve,
  cardEffect,
  bonusShield,
  cardFace,
  cardTime,
  cloneBattle,
  defaultKeep,
  evolveCost,
  finishRound,
  hasEvolution,
  keepLimit,
  needsTarget,
  patternAt,
  ROUND_TICKS,
  sealsFrom,
  spendsForHits,
  targetsAt,
} from '../game/battle';
import {
  baseId,
  cardDef,
  CARDS,
  cardsFor,
  evolvedForm,
  FORM_NAMES,
  formsOf,
  nextRoutes,
  PARTNER_IDS,
  PARTNERS,
  passiveText,
  PLUS,
  poolCards,
  ROUTES,
  STAGE_NAMES,
} from '../game/content';
import type { FormDef } from '../game/content';
import { CHAPTER_LABELS, CHAPTER_STOPS, FORKS_AT, LAST_STOP } from '../game/journey';
import type {
  Action,
  Battle,
  BattleEvent,
  Effect,
  Enemy,
  EnemyAction,
  EnemyActionDef,
  PartnerId,
  Pool,
  RouteId,
  Seal,
} from '../game/types';
import { CLAUSE, t } from '../lang';

export type Selection = { kind: 'card'; uid: number } | { kind: 'evolve' };

export interface Choice {
  title: string;
  text: string;
  effect: Effect | null;
  /** 实际耗时；进化不耗时。 */
  time: number;
  landing: number;
  playable: boolean;
  /** 不能执行时的原因。 */
  blocked?: string;
  /** 需要目标时可选的敌人下标；不需要目标为 null。 */
  targets: number[] | null;
  /** 需要选择时刻来放符印。 */
  needsTick: boolean;
}

/** 把当前选中的牌或进化整理成可展示、可执行的选项。 */
export function describeSelection(b: Battle, selection: Selection): Choice | null {
  if (selection.kind === 'evolve') {
    const ready = hasEvolution(b);
    return {
      title: ready
        ? t(
            `进化为${FORM_NAMES[evolvedForm(b.partner, b.route, b.tier)]}`,
            `Evolve to ${FORM_NAMES[evolvedForm(b.partner, b.route, b.tier)]}`,
          )
        : t('进化', 'Evolve'),
      text:
        (b.route && passiveText(b.route, b.tier)) ||
        t('手牌翻面一回合', 'Flips your hand for one turn'),
      effect: null,
      time: 0,
      landing: b.cursor,
      playable: canEvolve(b),
      blocked: ready
        ? t(`羁绊 ${b.bond}/${evolveCost(b)}`, `Bond ${b.bond}/${evolveCost(b)}`)
        : t('打完这一场才能进化', 'You can evolve after this fight'),
      targets: null,
      needsTick: false,
    };
  }
  const card = b.hand.find((c) => c.uid === selection.uid);
  if (!card) return null;
  const effect = cardEffect(b, card.id);
  const time = cardTime(b, card.id);
  const landing = b.cursor + time;
  const targets = needsTarget(effect) ? targetsAt(b, landing) : null;
  const inTime = landing <= ROUND_TICKS;
  const paid = affords(b, effect);
  const bar = barred(b, card.uid, landing);
  const { name, exhaust } = cardDef(card.id);
  return {
    title: name,
    text: effectText(effect, exhaust),
    effect,
    time,
    landing,
    playable: inTime && paid && !bar && targets?.length !== 0,
    blocked: bar
      ? {
          glare: t('被红瞳定住了', 'Locked by the Red Eye'),
          ice: t('不能停在冰上', "Can't land on ice"),
        }[bar]
      : !inTime
        ? t('时间不够', 'Not enough time')
        : paid
          ? t('没有可选目标', 'No target')
          : t('生命不够付', 'Not enough HP to pay'),
    targets,
    needsTick: !!effect.seal,
  };
}

export function toAction(selection: Selection, target?: number, at?: number): Action {
  if (selection.kind === 'evolve') return { type: 'evolve' };
  return { type: 'play', uid: selection.uid, target, at };
}

/** 某回合某时刻是否有敌人行动：本回合看实际时间轴，之后的回合看模板。 */
export const actsAt = (b: Battle, round: number, at: number) =>
  b.enemies.some(
    (e) =>
      e.hp > 0 &&
      (round === b.round
        ? e.actions.some((a) => a.at === at && a.state === 'pending')
        : patternAt(e, round).some((a) => a.at === at)),
  );

/** 下回合某时刻敌人合计的伤害；没有攻击为 0。 */
export const nextDamageAt = (b: Battle, at: number) =>
  b.enemies
    .filter((e) => e.hp > 0)
    .flatMap((e) =>
      patternAt(e, b.round + 1).map((a) =>
        a.at === at && a.damage ? (a.damage + e.strength) * (a.hits ?? 1) : 0,
      ),
    )
    .reduce((total, damage) => total + damage, 0);

/** 这些符印什么时候触发、赶不赶得上敌人出手。挑格子时跟着变，点时间轴上的符印也看这一句。 */
export function sealTiming(b: Battle, seals: Seal[]) {
  const [first] = seals;
  const ticks = new Set(seals.map((seal) => `${seal.round}-${seal.at}`)).size;
  const hits = new Set(
    seals
      .filter((seal) => actsAt(b, seal.round, seal.at))
      .map((seal) => `${seal.round}-${seal.at}`),
  ).size;
  const delay = Math.max(...seals.map((seal) => seal.delay));
  const next = first.round > b.round;
  const when = t(
    `${next ? '下轮' : ''}第 ${first.at} 格`,
    `step ${first.at}${next ? ' next turn' : ''}`,
  );
  const gain = delay
    ? t(`翻倍并推迟 ${delay} 格`, `×2 and delay ${delay}`)
    : t('伤害翻倍', '×2 damage');
  if (ticks === 1 && hits && seals.every((seal) => seal.hunt))
    return t(`跟住${when}的行动，伤害翻倍`, `Follows the move on ${when}: ×2 damage`);
  if (ticks === 1)
    return hits
      ? t(`${when}触发，赶上敌人出手，${gain}`, `Triggers on ${when} as the enemy acts: ${gain}`)
      : t(`${when}触发，那时没有敌人出手`, `Triggers on ${when}. No enemy acts then`);
  return hits
    ? t(
        `${when}起触发 ${ticks} 次，${hits} 次赶上敌人出手翻倍`,
        `Triggers ${ticks} times from ${when}. ×2 on ${hits} of them`,
      )
    : t(
        `${when}起触发 ${ticks} 次，都没赶上敌人出手`,
        `Triggers ${ticks} times from ${when}. No enemy acts then`,
      );
}

/** 符印的默认时刻：能踩中最多行动、且最早触发。 */
export function defaultTick(b: Battle, effect: Effect, landing: number) {
  const score = (at: number) => {
    const seals = sealsFrom(b, effect, at, landing);
    const stepped = seals.filter((seal) => actsAt(b, seal.round, seal.at)).length;
    return stepped * 100 - (at <= landing ? 20 : 0) - at;
  };
  return [1, 2, 3, 4, 5, 6].sort((x, y) => score(y) - score(x))[0];
}

/**
 * 回合结束时留下的牌：玩家指定的优先，空位按默认规则补满。
 * pins 里 true 为指定留下，false 为指定不留，后指定的覆盖先指定的。
 */
export function keptCards(b: Battle, pins: [uid: number, keep: boolean][]) {
  const { hand } = b;
  const inHand = (uid: number) => hand.some((card) => card.uid === uid);
  const pinned = pins.filter(([uid, keep]) => keep && inHand(uid)).map(([uid]) => uid);
  const limit = keepLimit(b);
  const chosen = pinned.slice(-limit);
  const free = hand.filter((card) => !pins.some(([uid]) => uid === card.uid));
  const auto = defaultKeep({ ...b, hand: free }).slice(0, limit - chosen.length);
  return [...chosen, ...auto];
}

export interface Preview {
  /** 走完这一步后的战斗状态。 */
  battle: Battle;
  events: BattleEvent[];
  hpLost: number;
}

/** 在副本上试走一步，返回会发生的事。回合内没有随机，预览与实际结果一致。 */
export function previewAction(b: Battle, action: Action): Preview | null {
  const copy = cloneBattle(b);
  if (action.type === 'end') finishRound(copy);
  else if (!applyAction(copy, action)) return null;
  return { battle: copy, events: copy.events, hpLost: b.hp - copy.hp };
}

const times = (count = 1) => (count > 1 ? `×${count}` : '');
const percent = (rate: number) => `${Math.round(rate * 100)}%`;
/** 某个数值的全部或几成。 */
const share = (rate: number, zh: string, en: string) =>
  rate === 1 ? t(zh, en) : t(`${zh}的 ${percent(rate)}`, `${percent(rate)} of ${en}`);

/** 每条说明由哪些字段决定、怎么写；顺序即显示顺序。改数值时文字自动跟着变。 */
const PHRASES: [(keyof Effect)[], (e: Effect) => string | number | boolean | undefined][] = [
  [
    ['cost'],
    (e) =>
      e.cost !== undefined &&
      (e.cost ? t(`失去 ${e.cost} 生命`, `Lose ${e.cost} HP`) : t('不失去生命', 'No HP cost')),
  ],
  [
    ['damage', 'hits'],
    (e) =>
      e.damage &&
      t(
        `${e.all ? '全体 ' : ''}${e.damage}${times(e.hits)} 伤害`,
        `${e.damage}${times(e.hits)} damage${e.all ? ' to all' : ''}`,
      ),
  ],
  [
    ['blockDamage'],
    (e) => e.blockDamage && t('追加', 'Adds ') + share(e.blockDamage, '当前护盾', 'your Shield'),
  ],
  [
    ['parryDamage'],
    (e) =>
      e.parryDamage &&
      t('追加', 'Adds ') + share(e.parryDamage, '本回合挡下伤害', 'damage blocked this turn'),
  ],
  [
    ['clash'],
    (e) => e.clash && t('落在敌人攻击时伤害翻倍', 'Double damage if it lands as an enemy attacks'),
  ],
  [
    ['preciseDamage'],
    (e) =>
      e.preciseDamage &&
      t(`本场每次精准防御＋${e.preciseDamage}`, `+${e.preciseDamage} per Perfect guard this fight`),
  ],
  [
    ['detonate'],
    (e) =>
      e.detonate && t(`消耗灼烧，每层＋${e.detonate}`, `Uses up Burn: +${e.detonate} per stack`),
  ],
  [
    ['burnDamage'],
    (e) =>
      e.burnDamage &&
      t(`不消耗灼烧，每层＋${e.burnDamage}`, `Keeps Burn: +${e.burnDamage} per stack`),
  ],
  [
    ['burningBonus'],
    (e) =>
      e.burningBonus &&
      t(`目标有灼烧时每段＋${e.burningBonus}`, `+${e.burningBonus} per hit on a burning enemy`),
  ],
  [
    ['firedDamage'],
    (e) =>
      e.firedDamage &&
      t(`本回合每触发一枚符印＋${e.firedDamage}`, `+${e.firedDamage} per Seal triggered this turn`),
  ],
  [
    ['delayDamage'],
    (e) =>
      e.delayDamage &&
      t(`目标每被推迟一格＋${e.delayDamage}`, `+${e.delayDamage} per step the enemy was delayed`),
  ],
  [
    ['bloodDamage'],
    (e) =>
      e.bloodDamage &&
      t(`本回合每付 1 生命＋${e.bloodDamage}`, `+${e.bloodDamage} per HP paid this turn`),
  ],
  // 噬能：没写换成什么的，就是每点多打一段。
  [
    ['spend', 'spendDamage', 'spendHeal'],
    (e) =>
      e.spend &&
      t(`最多用 ${e.spend} 噬能，每点`, `Up to ${e.spend} Charge: each `) +
        (e.spendDamage
          ? t(`＋${e.spendDamage} 伤害`, `+${e.spendDamage} damage`)
          : e.spendHeal
            ? t(`回复 ${e.spendHeal} 生命`, `heals ${e.spendHeal} HP`)
            : t('多打一段', 'adds a hit')),
  ],
  [['impact'], (e) => (e.impact ?? 1) > 1 && t(`冲击 ${e.impact}`, `Impact ${e.impact}`)],
  [['shield'], (e) => e.shield && t(`${e.shield} 护盾`, `${e.shield} Shield`)],
  [
    ['burnShield'],
    // 小于 1 时写成「每几层＋1」，不出现小数。
    (e) =>
      e.burnShield &&
      t(
        `场上每 ${Math.round(1 / e.burnShield)} 层灼烧＋1 护盾`,
        `+1 Shield per ${Math.round(1 / e.burnShield)} Burn in play`,
      ),
  ],
  [
    ['sealShield'],
    (e) =>
      e.sealShield &&
      t(`场上每枚符印＋${e.sealShield} 护盾`, `+${e.sealShield} Shield per Seal in play`),
  ],
  [
    ['delayShield'],
    (e) =>
      e.delayShield &&
      t(
        `本回合每推迟一格＋${e.delayShield} 护盾`,
        `+${e.delayShield} Shield per step delayed this turn`,
      ),
  ],
  [
    ['chargeShield'],
    (e) =>
      e.chargeShield &&
      t(`每点噬能＋${e.chargeShield} 护盾`, `+${e.chargeShield} Shield per Charge`),
  ],
  [
    ['bloodShield'],
    (e) =>
      e.bloodShield &&
      t(
        `本回合每付 1 生命＋${e.bloodShield} 护盾`,
        `+${e.bloodShield} Shield per HP paid this turn`,
      ),
  ],
  [
    ['devour'],
    (e) =>
      e.devour &&
      t(`消耗灼烧，每层＋${e.devour} 护盾`, `Uses up Burn: +${e.devour} Shield per stack`),
  ],
  [['holdBlock'], (e) => e.holdBlock && t('护盾留到下回合', 'Shield lasts into next turn')],
  [['counter'], (e) => e.counter && t('精准时，下次攻击翻倍', 'Perfect: next attack deals double')],
  [
    ['riposte'],
    (e) => e.riposte && t(`精准时，反伤 ${e.riposte}`, `Perfect: reflect ${e.riposte}`),
  ],
  [
    ['burn'],
    (e) =>
      e.burn &&
      t(
        `${e.all && !e.damage ? '全体 ' : ''}${e.burn} 灼烧`,
        `${e.burn} Burn${e.all && !e.damage ? ' to all' : ''}`,
      ),
  ],
  [
    ['burnDouble'],
    (e) =>
      e.burnDouble && t(`灼烧翻倍，最多＋${e.burnDouble}`, `Doubles Burn by up to ${e.burnDouble}`),
  ],
  [
    ['delay'],
    (e) =>
      e.delay &&
      t(
        `${e.all ? '全体' : '敌人'}${e.delay > 0 ? '推迟' : '提前'} ${Math.abs(e.delay)} 格`,
        `${e.delay > 0 ? 'Delay' : 'Speed up'} ${e.all ? 'all' : 'enemy'} by ${Math.abs(e.delay)}`,
      ),
  ],
  [
    ['seal', 'sealSpan'],
    (e) =>
      e.seal &&
      ((e.sealSpan ?? 1) > 1
        ? t(
            `选一格连放 ${e.sealSpan} 枚符印，到时各 ${e.seal} 伤害`,
            `Place ${e.sealSpan} Seals in a row: ${e.seal} damage each`,
          )
        : t(`选一格放符印，到时 ${e.seal} 伤害`, `Place a Seal: ${e.seal} damage`)),
  ],
  [
    ['sealDelay'],
    (e) =>
      e.sealDelay && t(`赶上出手推迟 ${e.sealDelay} 格`, `Delays ${e.sealDelay} if an enemy acts`),
  ],
  [
    ['sealHunt'],
    (e) =>
      e.sealHunt &&
      t(
        `跟住那格的行动，每推迟一格＋${e.sealHunt}`,
        `Follows the move there: +${e.sealHunt} per step delayed`,
      ),
  ],
  [
    ['sealBoost'],
    (e) =>
      e.sealBoost && t(`场上符印伤害＋${e.sealBoost}`, `Seals in play get +${e.sealBoost} damage`),
  ],
  [
    ['release'],
    (e) =>
      e.release &&
      t(`场上符印立即触发，伤害×${e.release}`, `All Seals trigger now at ×${e.release} damage`),
  ],
  [['rally'], (e) => e.rally && t(`本回合攻击每段＋${e.rally}`, `Hits get +${e.rally} this turn`)],
  [['haste'], (e) => e.haste && t(`下一张牌耗时－${e.haste}`, `Next card: time -${e.haste}`)],
  [
    ['dodge'],
    (e) =>
      e.dodge &&
      (e.dodge > 1
        ? t(`躲开之后 ${e.dodge} 次攻击`, `Dodge the next ${e.dodge} attacks`)
        : t('躲开下一次攻击', 'Dodge the next attack')),
  ],
  [['charge'], (e) => e.charge && t(`噬能＋${e.charge}`, `+${e.charge} Charge`)],
  [
    ['breakCharge'],
    (e) =>
      e.breakCharge && t(`打出破绽时噬能＋${e.breakCharge}`, `+${e.breakCharge} Charge on Break`),
  ],
  [['steal'], (e) => e.steal && t('偷走下一个行动和敌人牌', 'Steal its next move and its card')],
  [
    ['bite'],
    (e) =>
      e.bite &&
      t(
        `${(e.hits ?? 1) > 1 ? '每段' : e.all ? '每个' : ''}咬中回复 ${e.bite} 生命`,
        `Heals ${e.bite} HP per hit`,
      ),
  ],
  [['heal'], (e) => e.heal && t(`回复 ${e.heal} 生命`, `Heal ${e.heal} HP`)],
  [
    ['chase'],
    (e) => e.chase && t('本回合推迟过敌人，耗时就是 0', 'Time 0 if an enemy was delayed this turn'),
  ],
  [['bond'], (e) => e.bond && t(`羁绊＋${e.bond}`, `+${e.bond} Bond`)],
];

/** 把效果写成一句话。 */
export function effectText(e: Effect, exhaust = false) {
  const parts = PHRASES.map(([, write]) => write(e)).filter(Boolean);
  return [...parts, ...(exhaust ? [t('每场一次', 'Once per fight')] : [])].join(CLAUSE);
}
/** 进化面与基础面不同的部分；没有变化的内容不重复写。 */
export function evolvedText(id: string) {
  const def = cardDef(id);
  const face = cardFace(id, true);
  const changed = (key: keyof Effect) => face[key] !== def[key];
  const parts = PHRASES.filter(([keys]) => keys.some(changed)).map(([, write]) => write(face));
  if (face.time !== def.time) parts.unshift(t(`耗时 ${face.time}`, `Time ${face.time}`));
  return parts.filter(Boolean).join(CLAUSE);
}

export type PartIcon =
  | 'damage'
  | 'shield'
  | 'burn'
  | 'impact'
  | 'boost'
  | 'bond'
  | 'seal'
  | 'delay'
  | 'haste'
  | 'heal'
  | 'bite'
  | 'counter'
  | 'dodge'
  | 'charge'
  | 'steal'
  | 'cost';
export interface Part {
  icon: PartIcon;
  text: string;
  /** 同一段文字拆开的写法：数字放大，前后缀用小字。 */
  pre: string;
  value: string;
  post: string;
  /** 升级前的数字，只在它变了的时候有；升级才添上的一项是 0。 */
  was?: string;
}

/** 随战况成长的首段伤害；目标不唯一时，取决于目标的部分无法确定。 */
function currentBonus(e: Effect, b: Battle) {
  const living = b.enemies.filter((enemy) => enemy.hp > 0);
  const only = living.length === 1 ? living[0] : null;
  const total =
    Math.floor((e.blockDamage ?? 0) * b.block + (e.parryDamage ?? 0) * b.parried) +
    (e.preciseDamage ?? 0) * b.stats.precise +
    (e.firedDamage ?? 0) * b.fired +
    (e.bloodDamage ?? 0) * b.paid +
    (e.spendDamage ?? 0) * Math.min(b.charge, e.spend ?? 0) +
    // 连打的只有第一段加，写不进「每段几点」里。
    ((e.hits ?? 1) + (spendsForHits(e) ? b.charge : 0) === 1 ? braveBonus(b) : 0) +
    (only
      ? ((e.detonate ?? 0) + (e.burnDamage ?? 0)) * only.burn + (e.delayDamage ?? 0) * only.delayed
      : 0);
  return { total, exact: !!only };
}

/** 卡面摘要：只有图标和数字。给出战斗状态时，随战况成长的伤害和护盾直接显示当前值。 */
export function summarize(e: Effect, b?: Battle, clashes = false): Part[] {
  const parts: Part[] = [];
  const add = (on: unknown, icon: PartIcon, value: string | number, pre = '', post = '') =>
    on && parts.push({ icon, pre, value: `${value}`, post, text: `${pre}${value}${post}` });
  // 打全体的牌，在第一项对敌人的效果上标一个「全」。
  const all = e.all ? t('全', 'All ') : '';
  /** 现在能用掉几点噬能。 */
  const spent = b ? Math.min(b.charge, e.spend ?? 0) : 0;
  if (e.damage) {
    const bonus = b ? currentBonus(e, b) : { total: 0, exact: false };
    const byTarget = e.detonate || e.burnDamage || e.delayDamage || e.burningBonus;
    const bySelf =
      e.blockDamage ||
      e.parryDamage ||
      e.preciseDamage ||
      e.firedDamage ||
      e.bloodDamage ||
      e.clash ||
      e.spend;
    const open = (byTarget && !bonus.exact) || (bySelf && !b);
    const each =
      (e.damage + (b?.rally ?? 0) + bonus.total) *
      (b?.counter ? 2 : 1) *
      (clashes && e.clash ? 2 : 1);
    const hits = (e.hits ?? 1) + (spendsForHits(e) ? spent : 0);
    add(true, 'damage', each, all, `${times(hits)}${open ? PLUS : ''}`);
  }
  if (e.shield) {
    const grows = e.burnShield || e.sealShield || e.delayShield || e.chargeShield || e.bloodShield;
    const living = b?.enemies.filter((enemy) => enemy.hp > 0) ?? [];
    const only = living.length === 1 ? living[0] : null;
    const open = (grows && !b) || (e.devour && !only);
    const extra = b ? bonusShield(b, e) + (e.devour ?? 0) * (only?.burn ?? 0) : 0;
    add(true, 'shield', e.shield + extra, '', open ? PLUS : '');
  }
  add(e.counter, 'counter', 2, '×');
  add(e.riposte, 'counter', e.riposte!);
  add(e.burn, 'burn', e.burn!, e.damage ? '' : all);
  add(e.burnDouble, 'burn', 2, '×');
  add(e.seal, 'seal', e.seal!, '', `${times(e.sealSpan)}${e.sealHunt ? PLUS : ''}`);
  add(e.sealBoost, 'seal', e.sealBoost!, '＋');
  add(e.release, 'seal', e.release!, '×');
  const later = (e.damage || e.burn ? '' : all) || '＋';
  add(e.delay, 'delay', Math.abs(e.delay ?? 0), (e.delay ?? 0) > 0 ? later : '－');
  add(e.sealDelay, 'delay', e.sealDelay!, '＋');
  add((e.impact ?? 1) > 1, 'impact', e.impact!);
  add(e.rally, 'boost', e.rally!, '＋');
  add(e.haste, 'haste', e.haste!, '－');
  add(e.dodge, 'dodge', e.dodge!, '×');
  add(e.heal, 'heal', e.heal!, '＋');
  add(e.bite, 'bite', e.bite!, '＋', times(e.hits));
  if (e.spendHeal) add(true, 'heal', b ? e.spendHeal * spent : e.spendHeal, '＋', b ? '' : '＋');
  add(e.steal, 'steal', 1, '＋');
  add(e.charge, 'charge', e.charge!, '＋');
  add(e.breakCharge, 'charge', e.breakCharge!, '＋');
  add(e.spend, 'charge', e.spend!, '－');
  add(e.bond, 'bond', e.bond!, '＋');
  add(e.cost, 'cost', e.cost!, '－');
  return parts;
}

/** 升级后的卡面摘要，变了的几项带上原来的数字。 */
export function comparedParts(before: Effect, after: Effect): Part[] {
  const old = summarize(before);
  const parts = summarize(after).map((part) => {
    const index = old.findIndex((was) => was.icon === part.icon && was.pre === part.pre);
    const was = index < 0 ? '0' : old.splice(index, 1)[0].value;
    return was === part.value ? part : { ...part, was };
  });
  if (parts.some((part) => part.was)) return parts;
  // 助燃升级的是上限，卡面上平时不写。
  return parts.map((part) =>
    part.icon === 'burn' && after.burnDouble
      ? { ...part, pre: '＋', value: `${after.burnDouble}`, was: `${before.burnDouble}` }
      : part,
  );
}

/** 升级说明里的一小段：was 是原来的数字，fresh 是升级才有的。 */
export interface Change {
  text: string;
  was?: string;
  fresh?: boolean;
}
/** 把升级前后的两句说明合成一句，只在变了的地方写出两个数字。 */
export function comparedText(before: string, after: string): Change[] {
  const shape = (text: string) => text.replace(/\d+(\.\d+)?/g, '#');
  const split = (text: string) => text.split(/(\d+(?:\.\d+)?)/);
  const old = before.split(CLAUSE);
  return after.split(CLAUSE).flatMap((clause, i): Change[] => {
    const comma = i ? [{ text: CLAUSE }] : [];
    const index = old.findIndex((was) => shape(was) === shape(clause));
    if (index < 0) return [...comma, { text: clause, fresh: true }];
    const was = split(old.splice(index, 1)[0]);
    return [
      ...comma,
      ...split(clause)
        .map((text, k) => (text === was[k] ? { text } : { text, was: was[k] }))
        .filter(({ text }) => text),
    ];
  });
}

export const actionDamage = (e: Enemy, a: EnemyActionDef) =>
  a.damage ? `${a.damage + e.strength}${times(a.hits)}` : '';

/** 接下来最早的一次敌方攻击；没有攻击时为 null。 */
function nextThreat(b: Battle) {
  let next: { enemy: number; action: EnemyAction } | null = null;
  b.enemies.forEach((e, enemy) => {
    if (e.hp <= 0) return;
    for (const action of e.actions)
      if (action.damage && action.state === 'pending' && (!next || action.at < next.action.at))
        next = { enemy, action };
  });
  return next as { enemy: number; action: EnemyAction } | null;
}

/** 预览里每次敌方攻击实际造成的失血，键为「敌人下标-行动下标」；0 是被完全挡下，dodge 是躲开了。 */
export const attackResults = (preview: Preview | null) =>
  new Map(
    preview?.events
      .filter((event) => event.kind === 'attack' || event.kind === 'dodge')
      .map((event) => [
        `${event.enemy}-${event.action}`,
        event.kind === 'dodge' ? ('dodge' as const) : (event.player ?? 0),
      ]),
  );

/** 点开时间轴上的敌方行动时显示的一行说明；已经过去的行动不必再说它有多快。 */
export function describeEnemyAction(e: Enemy, a: EnemyAction) {
  const parts: string[] = [];
  if (a.damage) parts.push(t(`${actionDamage(e, a)} 伤害`, `${actionDamage(e, a)} damage`));
  if (a.heal) parts.push(t(`全体回复 ${a.heal} 生命`, `Heals all ${a.heal} HP`));
  if (a.shield) parts.push(t(`${a.shield} 护盾`, `${a.shield} Shield`));
  if (a.unbond) parts.push(t(`羁绊－${a.unbond}`, `-${a.unbond} Bond`));
  if (a.strength) parts.push(t(`每段伤害＋${a.strength}`, `+${a.strength} damage per hit`));
  if (a.guardAllies) parts.push(t('替同伴承伤', 'Guards allies'));
  if (a.swift && a.state === 'pending') parts.push(t('迅：同格先出手', 'Acts first'));
  const state =
    a.state === 'done'
      ? t('（已结算）', ' (done)')
      : a.state === 'cancelled'
        ? t('（已取消）', ' (canceled)')
        : '';
  return `${a.name}${state}${t(' ', ': ')}${parts.join(CLAUSE)}`;
}

/** 选中的牌打出去会出现的关键结果，写在它的卡面上；没选中的不提示，让玩家自己找。 */
export function cardHint(b: Battle, uid: number, target: number | null) {
  const choice = describeSelection(b, { kind: 'card', uid });
  if (!choice?.playable) return null;
  const aim = target !== null && choice.targets?.includes(target) ? target : choice.targets?.[0];
  const at = choice.needsTick ? defaultTick(b, choice.effect!, choice.landing) : undefined;
  const events = previewAction(b, toAction({ kind: 'card', uid }, aim, at))?.events ?? [];
  // 只算这张牌自己带来的结果，途中符印和灼烧造成的不算。
  const kinds = new Set(events.map((event) => event.kind));
  if (kinds.has('kill') && choice.effect?.damage)
    return kinds.has('drop') ? t('掉落', 'Drop') : t('击败', 'Defeat');
  if (kinds.has('break') && choice.effect?.damage) return t('破绽', 'Break');
  if (kinds.has('precise')) return t('精准', 'Perfect');
  if (choice.effect?.clash && kinds.has('counter')) return t('翻倍', '×2');
  return null;
}

export interface Tip {
  text: string;
  /** 建议点哪里。 */
  at: 'card' | 'evolve' | 'end';
  /** 建议点的手牌。 */
  uid?: number;
}
/** 第一次战斗时的指引：每次只说一件事，指着该点的那张牌。 */
export function coach(b: Battle): Tip {
  if (b.cursor === 0 && canEvolve(b))
    return { at: 'evolve', text: t('羁绊够了，进化！', 'Your Bond is full. Evolve!') };
  const play = (uid: number, text: string): Tip => ({ at: 'card', uid, text });
  const cards = b.hand
    .map((card) => ({
      uid: card.uid,
      choice: describeSelection(b, { kind: 'card', uid: card.uid })!,
    }))
    .filter(({ choice }) => choice.playable && choice.effect);
  const threat = nextThreat(b);
  const guards = cards.filter(({ choice }) => choice.effect!.shield && choice.time > 0);
  const strikes = cards
    .filter(({ choice }) => choice.effect!.damage || choice.effect!.seal)
    .sort((x, y) => (y.choice.effect!.damage ?? 0) - (x.choice.effect!.damage ?? 0));
  if (threat) {
    const exact = guards.find(({ choice }) => choice.landing === threat.action.at);
    if (exact)
      return play(exact.uid, t('格数正好，能挡住这一下', 'Just the right time to block this hit'));
    const quick = strikes.find(({ choice }) => choice.landing < threat.action.at);
    if (quick)
      return play(
        quick.uid,
        t('它出手前还有空，先进攻', "There's time before it acts. Attack first"),
      );
    const early = guards.find(({ choice }) => choice.landing < threat.action.at);
    if (early) return play(early.uid, t('先把护盾架起来', 'Put up a Shield first'));
  }
  if (strikes.length)
    return play(
      strikes[0].uid,
      threat
        ? t('换一次伤害', 'Trade a hit')
        : t('它不会再攻击，进攻', "It won't attack again. Strike"),
    );
  return { at: 'end', text: t('这回合够了，结束回合', "That's enough. End the turn") };
}

/** 这个形态用在第几章：从选它以后，到下一次再选为止。 */
export function chaptersOf(partner: PartnerId, { id, route }: FormDef) {
  const from = route ? FORKS_AT[ROUTES[route].after] + 1 : 0;
  const until = Math.min(
    LAST_STOP,
    ...nextRoutes(partner, route).map((next) => FORKS_AT[ROUTES[next].after]),
  );
  const used = CHAPTER_LABELS.filter((_, i) => {
    const [start, end] = [i * CHAPTER_STOPS, (i + 1) * CHAPTER_STOPS - 1];
    return end >= from && start <= until && evolvedForm(partner, route, i + 1) === id;
  });
  return used.length > 1 ? t(`${used[0]}起`, `From ${used[0]}`) : used[0];
}
/** 变成这个形态时新开放、而且拿得到的牌；成长期是开局的牌。选定最后的路线以后只算主要的那种能力。 */
export function cardsAt(partner: PartnerId, { tier, until, route }: FormDef) {
  if (!tier) return [...new Set(PARTNERS[partner].deck)];
  const own = cardsFor(partner, route, until);
  const { abilities, next } = route ? ROUTES[route] : { ...PARTNERS[partner], next: true };
  return (next ? abilities : abilities.slice(0, 1))
    .flatMap(poolCards)
    .filter((id) => CARDS[id].stage! >= tier && own.includes(id));
}

/**
 * 特殊牌上画谁：拿得到它的形态里，画它开放那个阶段的，所以完全体的牌和究极体的牌长得不一样。
 * 先看眼下这条路线，再看眼下这位搭档，再看开放过的；都不是就取第一个。没走过的隐藏路线不画出来。
 */
export function wearerOf(
  id: string,
  { partner, route, found }: { partner: PartnerId; route: RouteId | null; found: string[] },
) {
  const stage = CARDS[baseId(id)].stage!;
  const able = PARTNER_IDS.flatMap((owner) =>
    formsOf(owner)
      .filter(
        (form) =>
          form.route &&
          form.tier <= stage &&
          stage <= form.until &&
          (!ROUTES[form.route].secret || form.route === route || found.includes(form.id)) &&
          cardsFor(owner, form.route, stage).includes(baseId(id)),
      )
      .map((form) => ({
        id: form.id,
        fit:
          (form.route === route ? 8 : 0) +
          (owner === partner ? 4 : 0) +
          (found.includes(form.id) ? 2 : 0) +
          // 自己就会这种能力的，排在从上一段带过来的前面。
          (ROUTES[form.route!].abilities.some((own) => own === CARDS[baseId(id)].pool) ? 1 : 0),
      })),
  );
  return able.reduce((best, form) => (form.fit > best.fit ? form : best)).id;
}

/** 哪几位搭档开局就带着这张牌。 */
export const ownersOf = (id: string) =>
  PARTNER_IDS.filter((partner) => PARTNERS[partner].deck.includes(id));

const KINDS = ['attack', 'guard', 'skill'];
/**
 * 图鉴的一页分几层：起始牌看是谁的，能力牌看哪个阶段开放，通用牌和敌人牌不分。
 * 同一层里攻击、防御、技能各自挨着，颜色才不会花。
 */
export function shelvesOf(pool: Pool): [name: string, ids: string[]][] {
  const kind = (id: string) => KINDS.indexOf(CARDS[id].kind);
  const ids = poolCards(pool).sort((x, y) => kind(x) - kind(y));
  const shelf = (name: string, has: (id: string) => boolean): [string, string[]] => [
    name,
    ids.filter(has),
  ];
  if (pool === 'common') return [['', ids]];
  // 同伴不多，接在敌人牌后面。
  if (pool === 'loot') return [['', [...ids, ...poolCards('friend')]]];
  if (pool === 'starter')
    return [
      shelf(t('都有', 'Everyone'), (id) => ownersOf(id).length > 1),
      ...PARTNER_IDS.map((partner) =>
        shelf(PARTNERS[partner].name, (id) => ownersOf(id).join() === partner),
      ),
    ];
  return [1, 2, 3].map((stage) => shelf(STAGE_NAMES[stage], (id) => CARDS[id].stage === stage));
}
