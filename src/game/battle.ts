// 时间轴战斗引擎：纯函数式状态变更，不依赖界面。规则对应 docs/design/重设计方案.md 第 3、4 节。
import { CARDS, ENEMIES, FORMS, PLAYER_ATTRIBUTE } from './content';
import type {
  Action,
  Attribute,
  Battle,
  BattleEvent,
  Card,
  Effect,
  Enemy,
  EnemyAction,
  EnemyDef,
} from './types';

export const ROUND_TICKS = 6;
export const BOND_CAP = 10;
export const BOND_CARRY = 3;
export const EVOLVE_COST = 3;
export const HASTE_COST = 1;
export const HAND_SIZE = 5;
export const KEEP_LIMIT = 2;
const PRECISE_RATE = 1.5;
const BREAK_RATE = 1.5;
/** 单次损失达到该值时获得 1 羁绊。 */
const CRISIS_HIT = 10;

/** 可切换的规则，供模拟工具成组对比；默认值即当前采用的规则。 */
export const RULES = {
  /** 维持费 = 阶段 + upkeepBase。 */
  upkeepBase: 1,
  /** 退化后本场能否再次进化。 */
  reEvolve: false,
  /** 进化瞬间的效果：cancel 打断每个敌人的下一个行动，shield 获得「阶段×5」护盾。 */
  evolveBurst: 'cancel' as 'cancel' | 'shield',
  /** 是否允许花羁绊加速下一张牌。 */
  haste: false,
  /** 大于 0 时进化改为定时：持续该回合数后直接退回成长期，不收维持费。 */
  duration: 0,
};

/** 进化后每回合的维持费。高于每回合 1 点的固定收入，形态要靠精准防御与破绽续上。 */
export const upkeep = (stage: number) => (stage > 0 ? stage + RULES.upkeepBase : 0);

const BEATS: Record<Attribute, Attribute | null> = { Va: 'Vi', Vi: 'Da', Da: 'Va', Un: null };
/** 攻击方对防守方的冲击倍率：克制翻倍，被克减半。 */
export const impactRate = (attacker: Attribute, defender: Attribute) =>
  BEATS[attacker] === defender ? 2 : BEATS[defender] === attacker ? 0.5 : 1;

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
  bond?: number;
  maxStage?: number;
}

export function startBattle(setup: BattleSetup): Battle {
  const b: Battle = {
    rng: setup.seed >>> 0,
    seq: 0,
    round: 0,
    cursor: 0,
    ticks: ROUND_TICKS,
    hp: setup.hp,
    maxHp: setup.maxHp,
    block: 0,
    bond: Math.min(BOND_CARRY, setup.bond ?? 0),
    stage: 0,
    peak: 0,
    formRounds: 0,
    maxStage: setup.maxStage ?? 1,
    rally: 0,
    haste: false,
    skillUsed: false,
    skillFree: false,
    burnedThisRound: false,
    draw: [],
    hand: [],
    discard: [],
    exhausted: [],
    enemies: setup.enemies.map((entry): Enemy => {
      const def = typeof entry === 'string' ? ENEMIES[entry] : entry;
      return {
        def,
        hp: def.hp,
        block: 0,
        poise: def.poise,
        poiseMax: def.poise,
        burn: 0,
        strength: 0,
        broken: false,
        guarding: false,
        actions: [],
      };
    }),
    outcome: 'ongoing',
    stats: {
      rounds: 0,
      hpLost: 0,
      damageDealt: 0,
      precise: 0,
      breaks: 0,
      cancelled: 0,
      evolutions: 0,
      degenerations: 0,
      hastes: 0,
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
    draw: [...b.draw],
    hand: [...b.hand],
    discard: [...b.discard],
    exhausted: [...b.exhausted],
    enemies: b.enemies.map((e) => ({ ...e, actions: e.actions.map((a) => ({ ...a })) })),
    stats: { ...b.stats },
    events: [],
  };
}

const emit = (b: Battle, event: BattleEvent) => {
  b.events.push(event);
};
const gainBond = (b: Battle, amount: number) => {
  b.bond = Math.min(BOND_CAP, b.bond + amount);
};
const alive = (b: Battle) => b.enemies.filter((e) => e.hp > 0);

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

/** 回合开始：敌人装载本回合的时间轴，结算羁绊与进化维持费，然后抽牌。 */
function beginRound(b: Battle) {
  b.round++;
  b.stats.rounds = b.round;
  b.cursor = 0;
  b.ticks = ROUND_TICKS;
  b.block = 0;
  b.rally = 0;
  b.haste = false;
  b.skillUsed = false;
  b.skillFree = false;
  b.burnedThisRound = false;
  for (const e of alive(b)) {
    // 破绽在下回合恢复：韧性回满且上限加 2。未被打出破绽时，已累计的冲击保留。
    if (e.broken) {
      e.poiseMax += 2;
      e.poise = e.poiseMax;
      e.broken = false;
    }
    e.block = 0;
    e.guarding = false;
    const template = e.def.pattern[(b.round - 1) % e.def.pattern.length];
    e.actions = template.map((a): EnemyAction => ({ ...a, state: 'pending' }));
  }
  gainBond(b, 1);
  if (b.stage > 0) {
    if (RULES.duration ? --b.formRounds > 0 : b.bond >= upkeep(b.stage)) {
      if (!RULES.duration) b.bond -= upkeep(b.stage);
    } else {
      b.stage = RULES.duration ? 0 : b.stage - 1;
      b.stats.degenerations++;
      // 退回成长期进入疲劳：本回合少一个时刻。
      if (b.stage === 0) b.ticks = ROUND_TICKS - 1;
      emit(b, { tone: 'bad', text: `羁绊不足，退化为${FORMS[b.stage].name}` });
    }
  }
  drawCards(b, HAND_SIZE);
}

function killEnemy(b: Battle, e: Enemy) {
  for (const a of e.actions) if (a.state === 'pending') a.state = 'cancelled';
  emit(b, { tone: 'good', text: `击败${e.def.name}` });
  if (e.def.onDeathStrength) {
    for (const ally of alive(b)) ally.strength += e.def.onDeathStrength;
    if (alive(b).length)
      emit(b, { tone: 'bad', text: `${e.def.name}消散，同伴每段伤害＋${e.def.onDeathStrength}` });
  }
  if (!alive(b).length) b.outcome = 'won';
}

function resolveEnemyAction(b: Battle, e: Enemy, a: EnemyAction) {
  if (b.outcome !== 'ongoing' || e.hp <= 0 || a.state !== 'pending') return;
  const index = b.enemies.indexOf(e);
  // 灼烧：每执行一次行动先受到等同层数的伤害，再减 1 层；烧死则行动不发生。
  if (e.burn > 0) {
    e.hp -= e.burn;
    b.stats.damageDealt += e.burn;
    emit(b, {
      tone: 'good',
      text: `${e.def.name}受到 ${e.burn} 灼烧`,
      enemy: index,
      amount: e.burn,
    });
    e.burn--;
    if (e.hp <= 0) {
      a.state = 'cancelled';
      killEnemy(b, e);
      return;
    }
  }
  a.state = 'done';
  if (a.shield) e.block += a.shield;
  if (a.strength) e.strength += a.strength;
  if (a.guardAllies) e.guarding = true;
  if (!a.damage) {
    emit(b, { tone: 'info', text: `${e.def.name}使用${a.name}`, enemy: index });
    return;
  }
  let total = 0;
  let blocked = 0;
  for (let h = 0; h < (a.hits ?? 1); h++) {
    const damage = a.damage + e.strength;
    const usable = a.pierce ? Math.floor(b.block / 2) : b.block;
    const absorbed = Math.min(damage, usable);
    b.block -= absorbed;
    blocked += absorbed;
    const lost = damage - absorbed;
    if (!lost) continue;
    b.hp -= lost;
    total += lost;
    b.stats.hpLost += lost;
    if (lost >= CRISIS_HIT) gainBond(b, 1);
    if (b.hp <= 0) {
      b.hp = 0;
      b.outcome = 'lost';
      break;
    }
  }
  emit(b, {
    tone: total ? 'bad' : 'good',
    text: total
      ? `${e.def.name}的${a.name}造成 ${total} 伤害${blocked ? `（挡下 ${blocked}）` : ''}`
      : `${e.def.name}的${a.name}被完全挡下`,
    player: total,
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

function cancelNext(b: Battle, e: Enemy) {
  const next = e.actions.filter((a) => a.state === 'pending').sort((x, y) => x.at - y.at)[0];
  if (!next) return;
  next.state = 'cancelled';
  b.stats.cancelled++;
  emit(b, { tone: 'good', text: `打断${e.def.name}的${next.name}`, enemy: b.enemies.indexOf(e) });
}

function hitEnemy(b: Battle, e: Enemy, damage: number, impact: number) {
  if (e.hp <= 0) return;
  const index = b.enemies.indexOf(e);
  let dealt = e.broken ? Math.floor(damage * BREAK_RATE) : damage;
  const absorbed = Math.min(dealt, e.block);
  e.block -= absorbed;
  dealt -= absorbed;
  e.hp -= dealt;
  b.stats.damageDealt += dealt;
  emit(b, {
    tone: dealt ? 'good' : 'info',
    text: dealt ? `${e.def.name}受到 ${dealt} 伤害` : `被${e.def.name}的护盾挡下`,
    enemy: index,
    amount: dealt,
  });
  if (e.hp <= 0) {
    killEnemy(b, e);
    return;
  }
  if (e.broken || impact <= 0) return;
  e.poise -= impact * impactRate(PLAYER_ATTRIBUTE, e.def.attribute);
  if (e.poise > 0) return;
  e.poise = 0;
  e.broken = true;
  b.stats.breaks++;
  gainBond(b, 1);
  emit(b, { tone: 'good', text: `${e.def.name}露出破绽`, enemy: index });
  cancelNext(b, e);
}

/** 卡牌在当前阶段实际生效的效果。 */
export function cardEffect(b: Battle, id: string): Effect {
  const def = CARDS[id];
  return def.evo && b.stage >= def.evo.stage ? { ...def, ...def.evo } : def;
}
export const needsTarget = (effect: Effect) => !!effect.damage && !effect.all;

function applyEffect(b: Battle, effect: Effect, target: number | undefined, precise: boolean) {
  const tick = b.cursor;
  if (effect.shield || effect.burnShield) {
    let shield = effect.shield ?? 0;
    if (effect.burnShield)
      shield += effect.burnShield * alive(b).reduce((total, e) => total + e.burn, 0);
    if (precise) {
      shield = Math.floor(shield * PRECISE_RATE);
      b.stats.precise++;
      gainBond(b, 1);
      emit(b, { tone: 'good', text: `精准防御，获得 ${shield} 护盾与 1 羁绊` });
    }
    b.block += shield;
  }
  if (effect.bond) gainBond(b, effect.bond);
  if (effect.damage) {
    const targets = effect.all
      ? b.enemies.filter((e) => targetable(e, tick))
      : target !== undefined && b.enemies[target]
        ? [b.enemies[redirect(b, target, tick)]]
        : [];
    // 古拉兽被动：每回合首次施加灼烧额外＋1 层，一张牌命中多个目标时都生效。
    const burnBonus = effect.burn && b.stage === 1 && !b.burnedThisRound ? 1 : 0;
    for (const e of targets) {
      let first = 0;
      if (effect.detonate && e.burn > 0) {
        first = e.burn * effect.detonate;
        e.burn = 0;
      }
      for (let h = 0; h < (effect.hits ?? 1) && e.hp > 0; h++) {
        const damage =
          effect.damage +
          b.rally +
          (b.stage === 2 ? 2 : 0) +
          (e.burn > 0 ? (effect.burningBonus ?? 0) : 0) +
          (h === 0 ? first : 0);
        hitEnemy(b, e, damage, effect.impact ?? 1);
      }
      if (effect.burn && e.hp > 0) {
        e.burn += effect.burn + burnBonus;
        b.burnedThisRound = true;
      }
    }
  }
  // 咆哮只强化之后的攻击，放在伤害结算之后。
  if (effect.rally) b.rally += effect.rally;
}

/** 该时刻有尚未结算的非迅捷攻击：护盾牌落在这里算精准防御。 */
export const preciseAt = (b: Battle, tick: number) =>
  b.enemies.some(
    (e) =>
      e.hp > 0 &&
      e.actions.some((a) => a.at === tick && a.state === 'pending' && !!a.damage && !a.swift),
  );

/** 时间前进 time 格，途经时刻的敌方行动依次结算；落点上牌先于非迅捷行动结算。 */
function advance(b: Battle, time: number, effect: Effect, target: number | undefined) {
  if (time === 0) {
    applyEffect(b, effect, target, false);
    return;
  }
  const landing = b.cursor + time;
  for (let tick = b.cursor + 1; tick < landing && b.outcome === 'ongoing'; tick++) {
    b.cursor = tick;
    resolveTick(b, tick);
  }
  if (b.outcome !== 'ongoing') return;
  b.cursor = landing;
  resolveTick(b, landing, true);
  if (b.outcome !== 'ongoing') return;
  applyEffect(b, effect, target, preciseAt(b, landing));
  if (b.outcome === 'ongoing') resolveTick(b, landing, false);
}

/** 每场战斗每个阶段只能进化一次：退化后本场不能再进化（RULES.reEvolve 可放开）。 */
export const canEvolve = (b: Battle) =>
  b.outcome === 'ongoing' &&
  b.bond >= EVOLVE_COST &&
  b.stage < b.maxStage &&
  (RULES.reEvolve || b.stage === b.peak);

export const canHaste = (b: Battle) =>
  RULES.haste && b.outcome === 'ongoing' && !b.haste && b.bond >= HASTE_COST;

export const formSkill = (b: Battle) => FORMS[b.stage]?.skill;
/** 加速使下一张有耗时的牌少花 1 个时刻。 */
export const cardTime = (b: Battle, id: string) => Math.max(0, CARDS[id].time - (b.haste ? 1 : 0));
export const skillTime = (b: Battle) =>
  b.skillFree ? 0 : Math.max(0, (formSkill(b)?.time ?? 0) - (b.haste ? 1 : 0));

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
  const offer = (effect: Effect, time: number, make: (target?: number) => Action) => {
    if (b.cursor + time > b.ticks) return;
    if (!needsTarget(effect)) actions.push(make());
    else for (const target of targetsAt(b, b.cursor + time)) actions.push(make(target));
  };
  const seen = new Set<string>();
  for (const card of b.hand) {
    if (seen.has(card.id)) continue;
    seen.add(card.id);
    offer(cardEffect(b, card.id), cardTime(b, card.id), (target) => ({
      type: 'play',
      uid: card.uid,
      target,
    }));
  }
  const skill = formSkill(b);
  if (skill && !b.skillUsed) offer(skill, skillTime(b), (target) => ({ type: 'skill', target }));
  if (canEvolve(b)) actions.push({ type: 'evolve' });
  if (canHaste(b)) actions.push({ type: 'haste' });
  actions.push({ type: 'end' });
  return actions;
}

/** 回合收尾：时间轴上剩余的敌方行动依次结算。不抽牌，供规划脚本评估而不偷看牌序。 */
export function finishRound(b: Battle) {
  for (let tick = b.cursor + 1; tick <= ROUND_TICKS && b.outcome === 'ongoing'; tick++) {
    b.cursor = tick;
    resolveTick(b, tick);
  }
}

/** 回合结束时会保留的牌（至多 2 张，优先保留耗时高的）。 */
export const keptCards = (b: Battle) =>
  [...b.hand].sort((x, y) => CARDS[y.id].time - CARDS[x.id].time).slice(0, KEEP_LIMIT);

function nextRound(b: Battle) {
  const kept = keptCards(b);
  b.discard.push(...b.hand.filter((card) => !kept.includes(card)));
  b.hand = kept;
  beginRound(b);
}

/** 执行一个行动；非法行动返回 false 且不改变状态。每次执行前清空事件记录。 */
export function applyAction(b: Battle, action: Action): boolean {
  if (b.outcome !== 'ongoing') return false;
  if (action.type === 'end') {
    b.events = [];
    finishRound(b);
    if (b.outcome === 'ongoing') nextRound(b);
    return true;
  }
  if (action.type === 'evolve') {
    if (!canEvolve(b)) return false;
    b.events = [];
    b.bond -= EVOLVE_COST;
    b.stage++;
    b.peak = Math.max(b.peak, b.stage);
    b.formRounds = RULES.duration;
    b.skillFree = true;
    b.skillUsed = false;
    b.stats.evolutions++;
    emit(b, { tone: 'good', text: `进化为${FORMS[b.stage].name}` });
    // 进化冲击：打断每个敌人下一个尚未结算的行动。
    if (RULES.evolveBurst === 'cancel') for (const e of alive(b)) cancelNext(b, e);
    else b.block += b.stage * 5;
    return true;
  }
  if (action.type === 'haste') {
    if (!canHaste(b)) return false;
    b.events = [];
    b.bond -= HASTE_COST;
    b.haste = true;
    b.stats.hastes++;
    return true;
  }
  let effect: Effect;
  let time: number;
  let card: Card | undefined;
  let spendsHaste: boolean;
  if (action.type === 'skill') {
    const skill = formSkill(b);
    if (!skill || b.skillUsed) return false;
    effect = skill;
    time = skillTime(b);
    spendsHaste = b.haste && !b.skillFree && skill.time > 0;
  } else {
    card = b.hand.find((c) => c.uid === action.uid);
    if (!card) return false;
    effect = cardEffect(b, card.id);
    time = cardTime(b, card.id);
    spendsHaste = b.haste && CARDS[card.id].time > 0;
  }
  const landing = b.cursor + time;
  if (landing > b.ticks) return false;
  if (needsTarget(effect)) {
    const e = action.target === undefined ? undefined : b.enemies[action.target];
    if (!e || !targetable(e, landing)) return false;
  }
  b.events = [];
  if (spendsHaste) b.haste = false;
  if (card) {
    b.hand = b.hand.filter((c) => c !== card);
    (CARDS[card.id].exhaust ? b.exhausted : b.discard).push(card);
  } else {
    b.skillUsed = true;
    b.skillFree = false;
  }
  advance(b, time, effect, action.target);
  return true;
}
