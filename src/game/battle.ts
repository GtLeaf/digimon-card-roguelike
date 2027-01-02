// 时间轴战斗引擎：纯函数式状态变更，不依赖界面。回合内没有随机，界面预览与实际结果一致。
import { BADGE } from './badges';
import type { BadgeId } from './badges';
import {
  cardDef,
  ENEMIES,
  evolvedForm,
  FORM_NAMES,
  lootOf,
  PARTNERS,
  passiveValue,
  ROUTES,
  usesCharge,
} from './content';
import type {
  Action,
  Battle,
  BattleEvent,
  Card,
  Effect,
  Enemy,
  EnemyAction,
  EnemyDef,
  PartnerId,
  PerkKind,
  RouteId,
  Seal,
} from './types';
import { t } from '../lang';

export const ROUND_TICKS = 6;
export const BOND_CAP = 8;
export const BOND_CARRY = 3;
/** 噬能上限，以及打出一次破绽得到的噬能。 */
export const CHARGE_CAP = 6;
export const BREAK_CHARGE = 2;
/** 隐藏路线要在这几回合内攒满羁绊。 */
export const RUSH_ROUNDS = 3;
export const HAND_SIZE = 5;
export const KEEP_LIMIT = 2;
/** 精准防御额外获得的护盾。固定加值让小护盾卡点更划算，大护盾不会一张解决所有问题。 */
export const PRECISE_BONUS = 4;
const BREAK_RATE = 1.5;
const COUNTER_RATE = 2;
/** 迎着敌人的攻击落下时的伤害倍率。 */
const CLASH_RATE = 2;
/** 符印触发时，命中正要行动的敌人（踩中）的伤害倍率。 */
export const STEP_RATE = 2;
/** 每个敌人每回合最多被推迟的格数。 */
export const DELAY_LIMIT = 3;

/** 可切换的规则，供模拟工具成组对比；默认值即当前采用的规则。 */
export const RULES = {
  evolveCost: 5,
  enemyHp: 1,
  enemyDamage: 1,
};

const rand = (b: Battle) => {
  b.rng = (Math.imul(1664525, b.rng) + 1013904223) >>> 0;
  return b.rng / 4294967296;
};
const shuffle = <T>(b: Battle, items: T[]) => {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(b) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export interface BattleSetup {
  seed: number;
  deck: string[];
  enemies: (string | EnemyDef)[];
  hp: number;
  maxHp: number;
  partner?: PartnerId;
  route?: RouteId | null;
  tier?: number;
  bond?: number;
  badges?: BadgeId[];
  /** 希望徽章还能不能用；不写就是还没用过。 */
  hope?: boolean;
}

export function startBattle(setup: BattleSetup): Battle {
  const badges = setup.badges ?? [];
  const softer = badges.includes('honesty') ? BADGE.honesty : 0;
  const b: Battle = {
    rng: setup.seed >>> 0,
    seq: 0,
    partner: setup.partner ?? 'guilmon',
    route: setup.route ?? null,
    tier: setup.tier ?? 1,
    round: 0,
    cursor: 0,
    hp: setup.hp,
    maxHp: setup.maxHp,
    block: 0,
    parried: 0,
    holdBlock: false,
    bond:
      Math.min(BOND_CARRY, setup.bond ?? 0) +
      (badges.includes('friendship') ? BADGE.friendship : 0),
    evolved: false,
    rally: 0,
    haste: 0,
    counter: false,
    dodge: 0,
    charge: 0,
    paid: 0,
    twinned: false,
    badges,
    hope: badges.includes('hope') && setup.hope !== false,
    struck: false,
    locked: null,
    ice: null,
    seals: [],
    fired: 0,
    draw: [],
    hand: [],
    discard: [],
    exhausted: [],
    enemies: setup.enemies.map((entry): Enemy => {
      const def = typeof entry === 'string' ? ENEMIES[entry] : entry;
      return {
        def,
        hp: Math.round(def.hp * RULES.enemyHp),
        block: 0,
        poise: def.poise - softer,
        poiseMax: def.poise - softer,
        burn: 0,
        strength: 0,
        broken: false,
        guarding: false,
        delayed: 0,
        actions: [],
      };
    }),
    drops: [],
    outcome: 'ongoing',
    stats: {
      rounds: 0,
      hpLost: 0,
      damageDealt: 0,
      precise: 0,
      breaks: 0,
      cancelled: 0,
      evolutions: 0,
      seals: 0,
      delayed: 0,
      burned: 0,
      played: 0,
      burnCards: 0,
      sealCards: 0,
      delayCards: 0,
      bloodCards: 0,
      spent: 0,
      rushBond: 0,
    },
    events: [],
  };
  b.draw = shuffle(
    b,
    setup.deck.map((id) => ({ uid: ++b.seq, id })),
  );
  beginRound(b);
  return b;
}

/** 复制战斗状态；事件记录不复制，副本从空记录开始。 */
export function cloneBattle(b: Battle): Battle {
  return {
    ...b,
    seals: b.seals.map((seal) => ({ ...seal })),
    draw: [...b.draw],
    hand: [...b.hand],
    discard: [...b.discard],
    exhausted: [...b.exhausted],
    enemies: b.enemies.map((e) => ({ ...e, actions: e.actions.map((a) => ({ ...a })) })),
    badges: [...b.badges],
    drops: [...b.drops],
    stats: { ...b.stats },
    events: [],
  };
}

/** 每发生一件事就交出当时的战斗状态，供界面按顺序播放。 */
export type Trace = (event: BattleEvent, battle: Battle) => void;
let trace: Trace | null = null;
const emit = (b: Battle, event: BattleEvent) => {
  b.events.push(event);
  trace?.(event, b);
};
const gainBond = (b: Battle, amount: number) => {
  b.bond = Math.min(BOND_CAP, b.bond + amount);
  if (b.round <= RUSH_ROUNDS) b.stats.rushBond = Math.max(b.stats.rushBond, b.bond);
};
const gainCharge = (b: Battle, amount: number) => {
  const gained = Math.min(amount, CHARGE_CAP - b.charge);
  if (gained <= 0) return;
  b.charge += gained;
  emit(b, { kind: 'energy', text: t(`噬能＋${gained}`, `+${gained} Charge`), amount: gained });
};
const alive = (b: Battle) => b.enemies.filter((e) => e.hp > 0);
/** 进化期间某种被动的数值；路线没有这种被动或未进化时为 0。 */
const passive = (b: Battle, kind: PerkKind) =>
  b.evolved && b.route ? passiveValue(b.route, b.tier, kind) : 0;

/** 敌人在某回合的时间轴模板。 */
export const patternAt = (e: Enemy, round: number) =>
  e.def.pattern[(round - 1 + (e.skip ?? 0)) % e.def.pattern.length];
/** 会倒数的敌人还有几回合开炮；0 就是这一回合。 */
export const countOf = (b: Battle, e: Enemy) =>
  e.def.rule === 'count'
    ? e.def.pattern.length - 1 - e.def.pattern.indexOf(patternAt(e, b.round))
    : null;
export const wears = (b: Battle, badge: BadgeId) => b.badges.includes(badge);
/** 回合结束时能留下几张牌。 */
export const keepLimit = (b: Battle) => KEEP_LIMIT + (wears(b, 'knowledge') ? BADGE.knowledge : 0);

function drawCards(b: Battle, count: number) {
  for (let i = 0; i < count; i++) {
    if (!b.draw.length) {
      if (!b.discard.length) return;
      b.draw = shuffle(b, b.discard);
      b.discard = [];
    }
    b.hand.push(b.draw.pop()!);
  }
}

/** 回合开始：退出进化，敌人装载本回合的时间轴，然后抽牌。 */
function beginRound(b: Battle) {
  // 上一回合打完得到的，算在上一回合里。
  gainBond(b, 1);
  b.round++;
  b.stats.rounds = b.round;
  b.cursor = 0;
  if (!b.holdBlock) b.block = 0;
  b.holdBlock = false;
  b.parried = 0;
  b.evolved = false;
  b.rally = 0;
  b.haste = 0;
  b.dodge = 0;
  b.paid = 0;
  b.twinned = false;
  b.struck = false;
  b.fired = 0;
  for (const e of alive(b)) {
    // 破绽在下回合恢复：韧性回满且上限加 2。未被打出破绽时，已削减的韧性保留。
    if (e.broken) {
      e.poiseMax += 2;
      e.poise = e.poiseMax;
      e.broken = false;
    }
    e.block = 0;
    e.guarding = false;
    e.delayed = 0;
    e.actions = patternAt(e, b.round).map((a): EnemyAction => ({ ...a, state: 'pending' }));
    if (RULES.enemyDamage !== 1)
      for (const a of e.actions) if (a.damage) a.damage = Math.round(a.damage * RULES.enemyDamage);
  }
  drawCards(b, HAND_SIZE);
  beset(b);
}

/** 精英每回合使的绊子：定住一张手牌，或者冻住它要出手的一格。 */
function beset(b: Battle) {
  const pick = <T>(items: T[]) => items[Math.floor(rand(b) * items.length)];
  b.locked = null;
  b.ice = null;
  for (const { def, actions } of alive(b)) {
    if (def.rule === 'glare' && b.hand.length) b.locked = pick(b.hand).uid;
    if (def.rule === 'ice') {
      const strikes = actions.filter((a) => a.damage).map((a) => a.at);
      b.ice = pick(strikes.length ? strikes : [2, 3, 4, 5]);
    }
  }
}

function killEnemy(b: Battle, e: Enemy) {
  for (const a of e.actions) if (a.state === 'pending') a.state = 'cancelled';
  emit(b, {
    kind: 'kill',
    text: t(`击败${e.def.name}`, `${e.def.name} is defeated`),
    enemy: b.enemies.indexOf(e),
  });
  const loot = e.broken && lootOf(e.def.id);
  if (loot) {
    b.drops.push(e.def.id);
    emit(b, {
      kind: 'drop',
      text: t(`掉落「${cardDef(loot).name}」`, `Dropped ${cardDef(loot).name}`),
      enemy: b.enemies.indexOf(e),
    });
  }
  if (e.def.onDeathStrength) {
    for (const ally of alive(b)) ally.strength += e.def.onDeathStrength;
    if (alive(b).length)
      emit(b, {
        kind: 'rage',
        text: t(
          `${e.def.name}消散，同伴每段伤害＋${e.def.onDeathStrength}`,
          `${e.def.name} fades. Its allies deal +${e.def.onDeathStrength} per hit`,
        ),
        enemy: b.enemies.indexOf(e),
      });
  }
  if (!alive(b).length) b.outcome = 'won';
}

/** 挨一下：先由护盾挡，剩下的扣生命。返回是不是靠希望徽章撑住的。 */
function suffer(b: Battle, damage: number) {
  const absorbed = Math.min(damage, b.block);
  b.block -= absorbed;
  b.parried += absorbed;
  const endured = b.hope && damage - absorbed >= b.hp;
  const lost = Math.min(b.hp, damage - absorbed) - (endured ? 1 : 0);
  b.hp -= lost;
  b.stats.hpLost += lost;
  if (endured) b.hope = false;
  if (b.hp <= 0) b.outcome = 'lost';
  return endured;
}

const endure = (b: Battle) =>
  emit(b, { kind: 'endure', text: t('希望徽章留住了 1 点生命', 'Hope kept 1 HP') });

function resolveEnemyAction(b: Battle, e: Enemy, a: EnemyAction) {
  if (b.outcome !== 'ongoing' || e.hp <= 0 || a.state !== 'pending') return;
  const index = b.enemies.indexOf(e);
  const action = e.actions.indexOf(a);
  // 灼烧：每执行一次行动先受到等同层数的伤害，再减 1 层；烧死则行动不发生。
  if (e.burn > 0) {
    const scorched = softened(e, e.burn);
    e.hp -= scorched;
    b.stats.damageDealt += scorched;
    b.stats.burned += scorched;
    emit(b, {
      kind: 'burn',
      text: t(`${e.def.name}受到 ${scorched} 灼烧`, `${e.def.name} takes ${scorched} Burn damage`),
      enemy: index,
      amount: scorched,
    });
    e.burn--;
    if (e.hp <= 0) {
      killEnemy(b, e);
      return;
    }
  }
  a.state = 'done';
  if (a.shield) e.block += a.shield;
  if (a.strength) e.strength += a.strength;
  if (a.guardAllies) e.guarding = true;
  if (a.unbond) b.bond = Math.max(0, b.bond - a.unbond);
  if (!a.damage) {
    emit(b, {
      kind: 'act',
      text: t(`${e.def.name}使用${a.name}`, `${e.def.name} uses ${a.name}`),
      enemy: index,
      action,
    });
    if (a.heal) for (const ally of alive(b)) mendEnemy(b, ally, a.heal);
    return;
  }
  if (b.dodge > 0) {
    b.dodge--;
    emit(b, {
      kind: 'dodge',
      text: t(`躲开了${e.def.name}的${a.name}`, `Dodged ${e.def.name}'s ${a.name}`),
      enemy: index,
      action,
    });
    return;
  }
  let total = 0;
  let blocked = 0;
  let endured = false;
  for (let h = 0; h < (a.hits ?? 1); h++) {
    const damage = a.damage + e.strength;
    const before = b.hp;
    const absorbed = Math.min(damage, b.block);
    endured = suffer(b, damage);
    blocked += absorbed;
    total += before - b.hp;
    if (endured || b.outcome !== 'ongoing') break;
  }
  emit(b, {
    kind: 'attack',
    text: total
      ? t(
          `${e.def.name}的${a.name}造成 ${total} 伤害${blocked ? `（挡下 ${blocked}）` : ''}`,
          `${e.def.name}'s ${a.name} deals ${total} damage${blocked ? ` (${blocked} blocked)` : ''}`,
        )
      : t(`${e.def.name}的${a.name}被完全挡下`, `${e.def.name}'s ${a.name} is fully blocked`),
    enemy: index,
    action,
    amount: blocked,
    player: total,
  });
  if (endured) endure(b);
  if (e.def.rule === 'drain') mendEnemy(b, e, total);
}

/** 敌人回复生命，不超过上限。 */
function mendEnemy(b: Battle, e: Enemy, amount: number) {
  const gained = Math.min(amount, e.def.hp - e.hp);
  if (gained <= 0) return;
  e.hp += gained;
  emit(b, {
    kind: 'heal',
    text: t(`${e.def.name}回复 ${gained} 生命`, `${e.def.name} heals ${gained} HP`),
    enemy: b.enemies.indexOf(e),
    amount: gained,
  });
}

/** 结算某一时刻上的敌方行动；swift 为 true 只结算迅捷行动，false 只结算其余。 */
function resolveTick(b: Battle, tick: number, swift?: boolean) {
  for (const e of b.enemies)
    for (const a of e.actions)
      if (a.at === tick && (swift === undefined || !!a.swift === swift))
        resolveEnemyAction(b, e, a);
}

export const targetable = (e: Enemy, tick: number) =>
  e.hp > 0 && !(e.def.vanishAfter !== undefined && tick > e.def.vanishAfter);

/** 举盾的敌人替同伴承受指定目标的攻击，自身不可选中或已破绽时失效。 */
export function redirect(b: Battle, index: number, tick: number) {
  const guard = b.enemies.findIndex(
    (e, i) => i !== index && e.guarding && !e.broken && targetable(e, tick),
  );
  return guard >= 0 ? guard : index;
}

/** 咬住这个行动的符印：已经跟上它的，或者还没跟上谁、正好放在它那一格的。 */
function huntersOf(b: Battle, e: Enemy, a: EnemyAction, at = a.at) {
  const enemy = b.enemies.indexOf(e);
  const action = e.actions.indexOf(a);
  return b.seals.filter(
    ({ hunt, prey, round, at: spot }) =>
      hunt &&
      round === b.round &&
      (prey ? prey.enemy === enemy && prey.action === action : spot === at),
  );
}

function cancelAction(b: Battle, e: Enemy, a: EnemyAction, verb: string) {
  a.state = 'cancelled';
  b.stats.cancelled++;
  emit(b, {
    kind: 'cancel',
    text: t(`${verb}${e.def.name}的${a.name}`, `${verb} ${e.def.name}'s ${a.name}`),
    enemy: b.enemies.indexOf(e),
    action: e.actions.indexOf(a),
  });
  // 猎物没能出手，跟着它的符印立刻咬上去。
  const hunters = huntersOf(b, e, a);
  b.seals = b.seals.filter((seal) => !hunters.includes(seal));
  for (const seal of hunters)
    if (b.outcome === 'ongoing') fireSeal(b, seal, e.hp > 0 ? [e] : [], 1);
}

/** 取消敌人接下来最早的一个行动。 */
function cancelNext(b: Battle, e: Enemy, verb: string) {
  const next = e.actions.filter((a) => a.state === 'pending').sort((x, y) => x.at - y.at)[0];
  if (next) cancelAction(b, e, next, verb);
}

/** 铁壁还在时，受到的伤害减半。 */
const softened = (e: Enemy, damage: number) =>
  e.def.rule === 'armor' && !e.broken ? Math.ceil(damage / 2) : damage;

/** 被护盾挡下的伤害弹回来。 */
function reflect(b: Battle, e: Enemy, damage: number) {
  const before = b.hp;
  const shield = b.block;
  const endured = suffer(b, damage);
  emit(b, {
    kind: 'attack',
    text: t(
      `${e.def.name}的护盾弹回 ${damage} 伤害`,
      `${e.def.name}'s Shield reflects ${damage} damage`,
    ),
    enemy: b.enemies.indexOf(e),
    amount: shield - b.block,
    player: before - b.hp,
  });
  if (endured) endure(b);
}

/** 打敌人一下，返回真正打掉的生命。 */
function hitEnemy(
  b: Battle,
  e: Enemy,
  damage: number,
  impact: number,
  source?: BattleEvent['source'],
) {
  if (e.hp <= 0 || b.outcome !== 'ongoing') return 0;
  const index = b.enemies.indexOf(e);
  let dealt = e.broken ? Math.floor(damage * BREAK_RATE) : softened(e, damage);
  const absorbed = Math.min(dealt, e.block);
  e.block -= absorbed;
  dealt -= absorbed;
  e.hp -= dealt;
  b.stats.damageDealt += dealt;
  emit(b, {
    kind: 'hit',
    text: dealt
      ? t(`${e.def.name}受到 ${dealt} 伤害`, `${e.def.name} takes ${dealt} damage`)
      : t(`被${e.def.name}的护盾挡下`, `Blocked by ${e.def.name}'s Shield`),
    enemy: index,
    amount: dealt,
    ...(source && { source }),
  });
  if (e.hp <= 0) {
    killEnemy(b, e);
    return dealt;
  }
  if (absorbed && e.def.rule === 'mirror') {
    reflect(b, e, absorbed);
    if (b.outcome !== 'ongoing') return dealt;
  }
  if (e.broken || impact <= 0) return dealt;
  e.poise -= impact;
  if (e.poise > 0) return dealt;
  e.poise = 0;
  e.broken = true;
  b.stats.breaks++;
  gainBond(b, 1);
  emit(b, {
    kind: 'break',
    text: t(`${e.def.name}露出破绽`, `${e.def.name} is in Break`),
    enemy: index,
  });
  cancelNext(b, e, t('打断', 'Interrupted'));
  // 从下一回合起重新数。
  if (e.def.rule === 'count') e.skip = e.def.pattern.length - (b.round % e.def.pattern.length);
  if (usesCharge(b.partner)) gainCharge(b, BREAK_CHARGE);
  return dealt;
}

/** 目标剩余行动整体移动；后移超出时间轴的取消，前移最多到指针的下一格。 */
function shiftActions(b: Battle, e: Enemy, amount: number) {
  if (e.hp <= 0) return;
  const pending = e.actions.filter((a) => a.state === 'pending');
  if (!pending.length) return;
  const move =
    amount > 0
      ? Math.min(amount, DELAY_LIMIT - e.delayed)
      : -Math.min(-amount, Math.max(0, Math.min(...pending.map((a) => a.at)) - b.cursor - 1));
  if (!move) return;
  for (const a of pending) {
    for (const seal of huntersOf(b, e, a)) {
      seal.prey = { enemy: b.enemies.indexOf(e), action: e.actions.indexOf(a) };
      seal.at += move;
      seal.power += seal.hunt! * Math.max(0, move);
    }
    a.at += move;
    if (a.chargeFrom) a.chargeFrom = Math.max(1, a.chargeFrom + move);
  }
  if (move < 0) {
    emit(b, {
      kind: 'shift',
      text: t(`${e.def.name}的行动提前 ${-move} 格`, `${e.def.name} acts ${-move} earlier`),
      enemy: b.enemies.indexOf(e),
      amount: move,
    });
    return;
  }
  e.delayed += move;
  b.stats.delayed += move;
  emit(b, {
    kind: 'shift',
    text: t(`${e.def.name}推迟 ${move} 格`, `${e.def.name} is delayed by ${move}`),
    enemy: b.enemies.indexOf(e),
    amount: move,
  });
  for (const a of pending)
    if (a.at > ROUND_TICKS && a.state === 'pending') cancelAction(b, e, a, t('取消', 'Canceled'));
  const sting = passive(b, 'sting');
  if (sting) hitEnemy(b, e, sting * move, 0, 'passive');
  gainCharge(b, passive(b, 'harvest') * move);
}

/** 触发一枚符印。踩中的敌人受到双倍伤害；没有踩中谁时，打最前面的敌人。 */
function fireSeal(b: Battle, seal: Seal, acting: Enemy[], rate = 1, focus?: Enemy) {
  const power = Math.round((seal.power + b.fired * passive(b, 'chain')) * rate);
  b.fired++;
  b.stats.seals++;
  emit(b, { kind: 'seal', text: t('符印触发', 'A Seal triggers'), amount: power });
  if (acting.length) {
    for (const e of acting) {
      hitEnemy(b, e, power * STEP_RATE, 1, 'seal');
      if (seal.delay) shiftActions(b, e, seal.delay);
    }
    return;
  }
  const target = focus && focus.hp > 0 ? focus : alive(b)[0];
  if (target) hitEnemy(b, target, power, 1, 'seal');
}

/** 指针走到某一时刻：先触发放在这里的符印。 */
function fireSealsAt(b: Battle, tick: number) {
  const due = () => b.seals.find((seal) => seal.round === b.round && seal.at === tick);
  // 一枚一枚来：前一枚把敌人推迟了，跟着它的那枚也就走了。
  for (let seal = due(); seal && b.outcome === 'ongoing'; seal = due()) {
    b.seals = b.seals.filter((other) => other !== seal);
    const acting = alive(b).filter((e) =>
      e.actions.some((a) => a.at === tick && a.state === 'pending'),
    );
    fireSeal(b, seal, acting);
  }
}

/** 卡牌当前生效的一面与耗时；进化的回合用进化面。 */
export function cardFace(id: string, evolved: boolean): Effect & { time: number } {
  const def = cardDef(id);
  return evolved ? { ...def, ...def.evo } : def;
}
export const cardEffect = (b: Battle, id: string) => cardFace(id, b.evolved);
/** 敌人被推迟过之后不花时间的牌，这会儿是不是已经不花了。 */
const chases = (b: Battle, effect: Effect) =>
  !!effect.chase && b.enemies.some((e) => e.delayed > 0);
/** 某一面现在要花的时间。 */
export const faceTime = (b: Battle, face: Effect & { time: number }) =>
  chases(b, face) ? 0 : Math.max(0, face.time - b.haste);
export const cardTime = (b: Battle, id: string) => faceTime(b, cardFace(id, b.evolved));

/** 需要指定敌人的效果。 */
export const needsTarget = (effect: Effect) =>
  !effect.all &&
  !!(effect.damage || effect.burn || effect.burnDouble || effect.devour || effect.delay);

/** 攻击某个目标时首段的追加伤害，不含每段加值。 */
function bonusDamage(b: Battle, e: Enemy, effect: Effect) {
  return (
    Math.floor((effect.blockDamage ?? 0) * b.block + (effect.parryDamage ?? 0) * b.parried) +
    (effect.preciseDamage ?? 0) * b.stats.precise +
    (effect.detonate ?? 0) * e.burn +
    (effect.burnDamage ?? 0) * e.burn +
    (effect.firedDamage ?? 0) * b.fired +
    (effect.delayDamage ?? 0) * e.delayed +
    (effect.bloodDamage ?? 0) * b.paid
  );
}
/** 勇气徽章：本回合第一次攻击的第一段追加的伤害。 */
export const braveBonus = (b: Battle) => (wears(b, 'courage') && !b.struck ? BADGE.courage : 0);
/** 随战况追加的护盾；吞噬灼烧的那部分要看打谁，不在这里。卡面上的数字也用它。 */
export const bonusShield = (b: Battle, effect: Effect) =>
  Math.floor((effect.burnShield ?? 0) * alive(b).reduce((total, e) => total + e.burn, 0)) +
  (effect.sealShield ?? 0) * b.seals.length +
  (effect.delayShield ?? 0) * alive(b).reduce((total, e) => total + e.delayed, 0) +
  (effect.chargeShield ?? 0) * b.charge +
  (effect.bloodShield ?? 0) * b.paid;
/** 用掉噬能，返回用了几点。 */
function spendCharge(b: Battle, most: number) {
  const spent = Math.min(most, b.charge);
  if (!spent) return 0;
  b.stats.spent += spent;
  if (!passive(b, 'endless')) b.charge -= spent;
  return spent;
}
/** 每点噬能让这张牌多打一段，而不是加伤害或回复。 */
export const spendsForHits = (effect: Effect) =>
  !!(effect.spend && effect.damage && !effect.spendDamage && !effect.spendHeal);

/** 精英不让打的牌：被红瞳定住的，或者会停在冰上的。 */
export const barred = (b: Battle, uid: number, landing: number): 'glare' | 'ice' | null =>
  b.locked === uid ? 'glare' : landing === b.ice && landing > b.cursor ? 'ice' : null;

/** 生命付不付得起：付完要还能站着。 */
export const affords = (b: Battle, effect: Effect) => b.hp > (effect.cost ?? 0);
/** 吸血牌：付出生命、咬中回复，或者靠付出的生命变强。 */
export const isBlood = (effect: Effect) =>
  !!(effect.cost || effect.bite || effect.bloodDamage || effect.bloodShield);

/** 敌人牌直接进手里，这一场里和自己的牌一样用；没有牌的敌人只被取消行动。 */
function stealFrom(b: Battle, e: Enemy) {
  cancelNext(b, e, t('偷走', 'Stole'));
  const loot = lootOf(e.def.id);
  if (!loot) return;
  b.hand.push({ uid: ++b.seq, id: loot });
  emit(b, {
    kind: 'drop',
    text: t(`偷到「${cardDef(loot).name}」`, `Stole ${cardDef(loot).name}`),
    enemy: b.enemies.indexOf(e),
    source: 'steal',
  });
}

/** 咬中回复的生命，一张牌合在一起算。 */
function suck(b: Battle, amount: number) {
  if (b.outcome === 'lost') return;
  const gained = Math.min(amount, b.maxHp - b.hp);
  if (!gained) return;
  b.hp += gained;
  emit(b, {
    kind: 'heal',
    text: t(`咬中，回复 ${gained} 生命`, `The bite heals ${gained} HP`),
    amount: gained,
  });
}

function applyEffect(
  b: Battle,
  effect: Effect,
  target: number | undefined,
  at: number | undefined,
  precise: boolean,
) {
  const tick = b.cursor;
  if (effect.cost) {
    // 出手前先挨了打，可能付不满：至少留 1 点。
    const paid = Math.min(effect.cost, b.hp - 1);
    b.hp -= paid;
    b.paid += paid;
    emit(b, { kind: 'cost', text: t(`失去 ${paid} 生命`, `Lost ${paid} HP`), amount: paid });
  }
  const spent = spendCharge(b, effect.spend ?? 0);
  const heal = (effect.heal ?? 0) + (effect.spendHeal ?? 0) * spent;
  if (heal) {
    b.hp = Math.min(b.maxHp, b.hp + heal);
    emit(b, { kind: 'heal', text: t(`回复 ${heal} 生命`, `Healed ${heal} HP`), amount: heal });
  }
  if (effect.bond) gainBond(b, effect.bond);
  const targets = effect.all
    ? b.enemies.filter((e) => targetable(e, tick))
    : target !== undefined && b.enemies[target]
      ? [b.enemies[redirect(b, target, tick)]]
      : [];

  let shield = (effect.shield ?? 0) + bonusShield(b, effect);
  if (effect.devour)
    for (const e of targets) {
      shield += e.burn * effect.devour;
      e.burn = 0;
    }
  let countered = false;
  if (shield > 0) {
    if (precise) shield += PRECISE_BONUS + (wears(b, 'purity') ? BADGE.purity : 0);
    b.block += shield;
    if (precise) {
      b.stats.precise++;
      gainBond(b, 1);
      emit(b, {
        kind: 'precise',
        text: t(`精准防御，护盾 ${shield}`, `Perfect guard: ${shield} Shield`),
        amount: shield,
      });
      b.locked = null;
      countered = !!effect.counter;
      const riposte = (effect.riposte ?? 0) + passive(b, 'riposte');
      if (riposte) for (const e of preciseFoes(b, tick)) hitEnemy(b, e, riposte, 1, 'passive');
    } else
      emit(b, { kind: 'shield', text: t(`护盾 ${shield}`, `${shield} Shield`), amount: shield });
  }
  if (effect.holdBlock) b.holdBlock = true;

  if (effect.damage && b.outcome === 'ongoing') {
    const clash = !!effect.clash && precise;
    const rate = (b.counter ? COUNTER_RATE : 1) * (clash ? CLASH_RATE : 1);
    if (b.counter || clash)
      emit(b, { kind: 'counter', text: t('反击，伤害翻倍', 'Counter: double damage') });
    b.counter = false;
    const brave = braveBonus(b);
    b.struck = true;
    const twin = spent && !b.twinned ? passive(b, 'twin') : 0;
    const again: [Enemy, number[]][] = [];
    let healed = 0;
    for (const e of targets) {
      const first = bonusDamage(b, e, effect) + (effect.spendDamage ?? 0) * spent + brave;
      const hits = (effect.hits ?? 1) + (spendsForHits(effect) ? spent : 0);
      const whole = !e.broken;
      b.stats.burned += ((effect.detonate ?? 0) + (effect.burnDamage ?? 0)) * e.burn * rate;
      if (effect.detonate) e.burn = 0;
      const each = effect.damage + b.rally + (e.burn > 0 ? (effect.burningBonus ?? 0) : 0);
      const blows = Array.from({ length: hits }, (_, h) => (each + (h ? 0 : first)) * rate);
      let bites = 0;
      for (const blow of blows) if (hitEnemy(b, e, blow, effect.impact ?? 1)) bites++;
      if (effect.bite && bites) healed += effect.bite * bites + passive(b, 'leech');
      if (effect.breakCharge && whole && e.broken) gainCharge(b, effect.breakCharge);
      if (twin) again.push([e, blows.map((blow) => Math.round(blow * twin))]);
    }
    suck(b, healed);
    if (twin) b.twinned = true;
    // 补的一轮不削韧性；只打一个的，它倒下了就换别人接着挨。
    for (const [e, blows] of again) {
      const next = e.hp > 0 || effect.all ? e : b.enemies[targetsAt(b, tick)[0]];
      for (const blow of blows) if (next) hitEnemy(b, next, blow, 0, 'twin');
    }
  }
  if (effect.charge) gainCharge(b, effect.charge);
  if (countered) b.counter = true;
  for (const e of targets) {
    if (e.hp <= 0) continue;
    if (effect.burn) e.burn += effect.burn + passive(b, 'kindle');
    if (effect.burnDouble) e.burn += Math.min(e.burn, effect.burnDouble);
    if (effect.delay) shiftActions(b, e, effect.delay);
    if (effect.steal) stealFrom(b, e);
  }
  if (b.outcome !== 'ongoing') return;

  if (effect.sealBoost) for (const seal of b.seals) seal.power += effect.sealBoost;
  if (effect.release) {
    const seals = [...b.seals].sort((x, y) => x.round - y.round || x.at - y.at);
    b.seals = [];
    for (const seal of seals)
      if (b.outcome === 'ongoing') fireSeal(b, seal, [], effect.release, targets[0]);
  }
  if (effect.seal && at !== undefined)
    for (const seal of sealsFrom(b, effect, at)) b.seals.push({ ...seal, uid: ++b.seq });
  // 咆哮与提速只影响之后的牌，放在最后。
  if (effect.rally) b.rally += effect.rally;
  if (effect.haste) b.haste += effect.haste;
  if (effect.dodge) b.dodge += effect.dodge;
}

/** 从所选时刻起连续放置的符印。起点已经走过时算下回合，放满一回合后接着排到再下一回合。 */
export function sealsFrom(b: Battle, effect: Effect, at: number, landing = b.cursor): Seal[] {
  const first = b.round + (at <= landing ? 1 : 0);
  return Array.from({ length: effect.sealSpan ?? 1 }, (_, i) => ({
    round: first + Math.floor((at + i - 1) / ROUND_TICKS),
    at: ((at + i - 1) % ROUND_TICKS) + 1,
    power: effect.seal ?? 0,
    delay: effect.sealDelay ?? 0,
    ...(effect.sealHunt && { hunt: effect.sealHunt }),
  }));
}

const attackersAt = (b: Battle, tick: number) =>
  alive(b).filter((e) =>
    e.actions.some((a) => a.at === tick && a.state === 'pending' && !!a.damage && !a.swift),
  );
/** 护盾牌落在该时刻算精准防御时，被挡下的敌人；有的路线早一格也算。 */
function preciseFoes(b: Battle, tick: number) {
  const now = attackersAt(b, tick);
  return now.length || !b.route || !ROUTES[b.route].early ? now : attackersAt(b, tick + 1);
}
/** 该时刻有尚未结算的非迅捷攻击：护盾牌落在这里算精准防御。 */
export const preciseAt = (b: Battle, tick: number) => preciseFoes(b, tick).length > 0;

/** 指针经过一个时刻：符印先触发，再结算敌方行动。 */
function passTick(b: Battle, tick: number) {
  b.cursor = tick;
  fireSealsAt(b, tick);
  if (b.outcome === 'ongoing') resolveTick(b, tick);
}

/** 时间前进 time 格；落点上依次结算符印、迅捷行动、这张牌、其余敌方行动。 */
function advance(
  b: Battle,
  time: number,
  effect: Effect,
  target: number | undefined,
  at: number | undefined,
) {
  if (time === 0) {
    applyEffect(b, effect, target, at, false);
    return;
  }
  const landing = b.cursor + time;
  while (b.cursor < landing - 1 && b.outcome === 'ongoing') passTick(b, b.cursor + 1);
  if (b.outcome !== 'ongoing') return;
  b.cursor = landing;
  fireSealsAt(b, landing);
  if (b.outcome === 'ongoing') resolveTick(b, landing, true);
  if (b.outcome !== 'ongoing') return;
  applyEffect(b, effect, target, at, preciseAt(b, landing));
  if (b.outcome === 'ongoing') resolveTick(b, landing, false);
}

/** 进化花多少羁绊；有的路线更便宜或更贵。 */
export const evolveCost = (b: Pick<Battle, 'route'>) =>
  (b.route && ROUTES[b.route].cost) || RULES.evolveCost;
/** 有没有能进化成的形态：小妖兽第一战还没有。 */
export const hasEvolution = (b: Pick<Battle, 'partner' | 'route' | 'tier'>) =>
  evolvedForm(b.partner, b.route, b.tier) !== PARTNERS[b.partner].forms[0];
/** 每回合最多进化一次，只持续到回合结束。 */
export const canEvolve = (b: Battle) =>
  b.outcome === 'ongoing' && !b.evolved && b.bond >= evolveCost(b) && hasEvolution(b);

/** 当前所处的形态编号。 */
export const currentForm = (b: Battle) => evolvedForm(b.partner, b.route, b.evolved ? b.tier : 0);

/** 指定落点上可以选中的目标；被举盾改向后等价的目标只保留一个。 */
export function targetsAt(b: Battle, tick: number) {
  const seen = new Set<number>();
  b.enemies.forEach((e, i) => {
    if (targetable(e, tick)) seen.add(redirect(b, i, tick));
  });
  return [...seen];
}

/** 当前所有合法行动；同名牌只列一次。 */
export function legalActions(b: Battle): Action[] {
  if (b.outcome !== 'ongoing') return [];
  const actions: Action[] = [];
  const seen = new Set<string>();
  for (const { uid, id } of b.hand) {
    if (uid === b.locked || seen.has(id)) continue;
    seen.add(id);
    const effect = cardEffect(b, id);
    const landing = b.cursor + cardTime(b, id);
    if (landing > ROUND_TICKS || !affords(b, effect) || barred(b, uid, landing)) continue;
    const targets = needsTarget(effect) ? targetsAt(b, landing) : [undefined];
    const ticks = effect.seal ? [1, 2, 3, 4, 5, 6] : [undefined];
    for (const target of targets)
      for (const at of ticks) actions.push({ type: 'play', uid, target, at });
  }
  if (canEvolve(b)) actions.push({ type: 'evolve' });
  actions.push({ type: 'end' });
  return actions;
}

/** 回合收尾：时间轴上剩余的符印与敌方行动依次结算。不抽牌，供规划脚本评估而不偷看牌序。 */
export function finishRound(b: Battle) {
  while (b.cursor < ROUND_TICKS && b.outcome === 'ongoing') passTick(b, b.cursor + 1);
}

/** 按时间轴模板，下回合敌人合计会造成的伤害。 */
export const nextIncoming = (b: Battle) =>
  alive(b)
    .flatMap((e) =>
      patternAt(e, b.round + 1).map((a) =>
        a.damage ? (a.damage + e.strength) * (a.hits ?? 1) : 0,
      ),
    )
    .reduce((total, damage) => total + damage, 0);

/** 下回合来袭达到该值时，自动保留优先留护盾牌。 */
const HEAVY_ROUND = 16;
/** 没有指定时自动保留的牌：下回合有重击就先留护盾，否则先留耗时高的攻击。 */
export function defaultKeep(b: Battle) {
  const heavy = nextIncoming(b) >= HEAVY_ROUND;
  const value = (id: string) => {
    const def = cardDef(id);
    const guard = !!def.shield && def.kind === 'guard';
    return (guard === heavy ? 100 : 0) + (heavy ? (def.shield ?? 0) : def.time * 10);
  };
  return [...b.hand]
    .sort((x, y) => value(y.id) - value(x.id))
    .slice(0, keepLimit(b))
    .map((card) => card.uid);
}

function nextRound(b: Battle, keep: number[]) {
  const stays = (card: Card) => keep.includes(card.uid);
  b.discard.push(...b.hand.filter((card) => !stays(card)));
  b.hand = b.hand.filter(stays);
  beginRound(b);
}

/** 执行一个行动；非法行动返回 false 且不改变状态。每次执行前清空事件记录。 */
export function applyAction(b: Battle, action: Action, onEvent: Trace | null = null): boolean {
  trace = onEvent;
  try {
    return perform(b, action);
  } finally {
    trace = null;
  }
}
function perform(b: Battle, action: Action): boolean {
  if (b.outcome !== 'ongoing') return false;
  if (action.type === 'end') {
    const keep = action.keep ?? defaultKeep(b);
    if (keep.length > keepLimit(b)) return false;
    b.events = [];
    finishRound(b);
    if (b.outcome === 'ongoing') nextRound(b, keep);
    return true;
  }
  if (action.type === 'evolve') {
    if (!canEvolve(b)) return false;
    b.events = [];
    b.bond -= evolveCost(b);
    b.evolved = true;
    b.stats.evolutions++;
    emit(b, {
      kind: 'evolve',
      text: t(`进化为${FORM_NAMES[currentForm(b)]}`, `Evolved to ${FORM_NAMES[currentForm(b)]}`),
    });
    if (wears(b, 'light')) b.haste += BADGE.light;
    gainCharge(b, passive(b, 'load') + passive(b, 'endless'));
    return true;
  }
  const card = b.hand.find((c) => c.uid === action.uid);
  if (!card) return false;
  const effect = cardEffect(b, card.id);
  const time = cardTime(b, card.id);
  const landing = b.cursor + time;
  if (landing > ROUND_TICKS || !affords(b, effect) || barred(b, card.uid, landing)) return false;
  if (needsTarget(effect)) {
    const e = action.target === undefined ? undefined : b.enemies[action.target];
    if (!e || !targetable(e, landing)) return false;
  }
  if (effect.seal && !(action.at && action.at >= 1 && action.at <= ROUND_TICKS)) return false;
  b.events = [];
  // 本来就不花时间的，提速留给下一张。
  if (effect.time > 0 && !chases(b, effect)) b.haste = 0;
  b.hand = b.hand.filter((c) => c !== card);
  (cardDef(card.id).exhaust ? b.exhausted : b.discard).push(card);
  b.stats.played++;
  if (effect.burn) b.stats.burnCards++;
  if (effect.seal) b.stats.sealCards++;
  if ((effect.delay ?? 0) > 0) b.stats.delayCards++;
  if (isBlood(effect)) b.stats.bloodCards++;
  advance(b, time, effect, action.target, action.at);
  return true;
}
