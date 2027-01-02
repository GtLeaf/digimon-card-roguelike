// 自动打法脚本。它们只读取公开信息：本回合与下回合的敌方时间轴、手牌与场面，不偷看牌序。
import {
  applyAction,
  BOND_CARRY,
  canEvolve,
  cardEffect,
  cardTime,
  cloneBattle,
  defaultKeep,
  finishRound,
  isBlood,
  keepLimit,
  legalActions,
  patternAt,
  preciseAt,
  sealsFrom,
  spendsForHits,
} from '../game/battle';
import { cardDef, ROUTES } from '../game/content';
import type { Action, Battle, CardDef, Enemy, Goal, Policy, RouteId } from '../game/types';

type Play = Extract<Action, { type: 'play' }>;

const pendingDamage = (b: Battle) =>
  b.enemies
    .filter((e) => e.hp > 0)
    .flatMap((e) =>
      e.actions
        .filter((a) => a.state === 'pending' && a.damage)
        .map((a) => (a.damage! + e.strength) * (a.hits ?? 1)),
    )
    .reduce((total, damage) => total + damage, 0);

/** 某回合某时刻有几个敌人行动：本回合看实际时间轴，之后的回合看模板。 */
function actorsAt(b: Battle, round: number, at: number) {
  return b.enemies.filter(
    (e) =>
      e.hp > 0 &&
      (round === b.round
        ? e.actions.some((a) => a.at === at && a.state === 'pending')
        : patternAt(e, round).some((a) => a.at === at)),
  ).length;
}

/** 符印的起点只考虑能踩中最多行动的两个时刻，避免把每个空时刻都搜一遍。 */
function pruneSeals(b: Battle, actions: Action[]): Action[] {
  const groups = new Map<string, { action: Play; score: number }[]>();
  const rest: Action[] = [];
  for (const action of actions) {
    if (action.type !== 'play' || action.at === undefined) {
      rest.push(action);
      continue;
    }
    const id = b.hand.find((card) => card.uid === action.uid)!.id;
    const landing = b.cursor + cardTime(b, id);
    const seals = sealsFrom(b, cardEffect(b, id), action.at, landing);
    const stepped = seals.reduce((n, seal) => n + actorsAt(b, seal.round, seal.at), 0);
    // 踩中数相同时，越早触发越好。
    const score = stepped * 100 - (seals[0].round - b.round) * 20 - seals[0].at;
    const key = `${action.uid}:${action.target}`;
    groups.set(key, [...(groups.get(key) ?? []), { action, score }]);
  }
  for (const group of groups.values())
    rest.push(
      ...group
        .sort((x, y) => y.score - x.score)
        .slice(0, 2)
        .map((entry) => entry.action),
    );
  return rest;
}

/** 随手打：能进化就进化；有打不住的伤害就先举盾，不看时机；其余按牌面伤害从高到低。 */
export const casual: Policy = (b) => {
  if (canEvolve(b)) return { type: 'evolve' };
  const plays = pruneSeals(b, legalActions(b)).filter((a): a is Play => a.type === 'play');
  if (!plays.length) return { type: 'end' };
  const exposed = b.block < pendingDamage(b);
  let best = plays[0];
  let bestScore = -Infinity;
  for (const action of plays) {
    const effect = cardEffect(b, b.hand.find((card) => card.uid === action.uid)!.id);
    const target = action.target === undefined ? null : b.enemies[action.target];
    const score =
      (exposed ? (effect.shield ?? 0) * 3 : 0) +
      (effect.damage ?? 0) *
        ((effect.hits ?? 1) + (spendsForHits(effect) ? Math.min(b.charge, effect.spend!) : 0)) +
      (effect.charge ?? 0) * 3 +
      (effect.burn ?? 0) * 2 +
      (effect.seal ?? 0) * (effect.sealSpan ?? 1) +
      (effect.detonate ?? 0) * (target?.burn ?? 0) +
      Math.max(0, effect.delay ?? 0) * 6 -
      (target ? target.hp * 0.01 : 0);
    if (score > bestScore) [best, bestScore] = [action, score];
  }
  return best;
};

export interface PlannerOptions {
  /** 每点羁绊的估值。 */
  bondWeight?: number;
  /** 进化时机：search 由搜索比较进化与不进化；asap 够羁绊就进化；never 从不。 */
  evolve?: 'search' | 'asap' | 'never';
  /** 每回合有该概率不做规划，改为随手打，用来近似会犯错的玩家。 */
  lapse?: number;
  /** 每次只往后想几张牌，打出一张再重新想；不给则一次想完整个回合。 */
  depth?: number;
  /** 想走的路线：选路线之前会偏向去做它的进化条件。 */
  aim?: RouteId;
}
/** 比每回合 1 点的收入略高：羁绊能换来一整回合的进化面。 */
export const BOND_WEIGHT = 5;
/** 每点噬能的估值：大约是它能换来的一段伤害。 */
const CHARGE_WEIGHT = 4;
/** 为了进化条件多做一次，愿意放弃多少收益。 */
const AIM_WEIGHT = 9;

const nextStep = (b: Battle, e: Enemy, at: number) =>
  patternAt(e, b.round + 1).some((a) => a.at === at);

/** 对「打完这一回合后的局面」的估值。 */
function evaluate(root: Battle, b: Battle, { bondWeight = BOND_WEIGHT, aim }: PlannerOptions) {
  if (b.outcome === 'lost') return -1e6;
  const hpWeight = 2 + 3 * (1 - b.hp / b.maxHp);
  let score = -(root.hp - b.hp) * hpWeight;
  if (b.outcome === 'won') return 500 + score + Math.min(b.bond, BOND_CARRY) * 2;
  score += b.stats.damageDealt - root.stats.damageDealt;
  b.enemies.forEach((e, i) => {
    if (e.hp <= 0) {
      if (root.enemies[i].hp > 0) score += 12;
      return;
    }
    // 灼烧按它之后还能造成的伤害估值，但不超过敌人剩余生命。
    score += Math.min(e.hp, e.burn * 2.5);
    if (!e.broken) score += (e.poiseMax - e.poise) * 1.5;
  });
  for (const seal of b.seals) {
    const steps = b.enemies.filter((e) => e.hp > 0 && nextStep(b, e, seal.at)).length;
    score += seal.power * (steps ? 2 * steps : 1) * 0.8;
  }
  if (b.counter) score += 8;
  if (b.holdBlock) score += b.block * 0.8;
  score += b.charge * CHARGE_WEIGHT;
  const goal = aim && ROUTES[aim].goal;
  if (goal) {
    const { stat } = goal;
    score += (b.stats[stat] - root.stats[stat]) * AIM_WEIGHT;
  }
  return score + b.bond * bondWeight;
}

const stateKey = (b: Battle) =>
  [
    b.cursor,
    b.hp,
    b.block,
    b.parried,
    b.bond,
    b.rally,
    b.haste,
    b.dodge,
    b.fired,
    b.charge,
    b.paid,
    +b.twinned,
    +b.struck,
    +b.hope,
    b.locked,
    b.stats.precise,
    `${+b.evolved}${+b.counter}${+b.holdBlock}`,
    b.hand
      .map((c) => c.id)
      .sort()
      .join(','),
    b.seals
      .map(
        (s) =>
          `${s.round}.${s.at}.${s.power}.${s.delay}.${s.hunt ?? 0}.${s.prey ? `${s.prey.enemy}-${s.prey.action}` : ''}`,
      )
      .sort()
      .join(','),
    b.enemies
      .map(
        (e) =>
          `${e.hp}/${e.block}/${e.poise}/${e.burn}/${e.strength}/${+e.broken}${+e.guarding}${e.delayed}${e.skip ?? 0}/${e.actions.map((a) => a.state[0] + a.at).join('')}`,
      )
      .join(';'),
  ].join('|');

/** 单回合搜索的节点上限，超过后只评估已展开的走法。 */
const NODE_LIMIT = 2500;

/** 穷举本回合内的出牌顺序、目标与符印位置，取回合结束时估值最高的走法。 */
function search(root: Battle, start: Battle, options: PlannerOptions) {
  let path: Action[] = [];
  let score = -Infinity;
  let nodes = 0;
  const seen = new Set<string>();
  const consider = (b: Battle, steps: Action[]) => {
    const value = evaluate(root, b, options);
    if (value > score) [path, score] = [steps, value];
  };
  const visit = (b: Battle, steps: Action[]) => {
    const ended = cloneBattle(b);
    finishRound(ended);
    consider(ended, [...steps, { type: 'end' }]);
    if (nodes >= NODE_LIMIT || steps.length >= (options.depth ?? Infinity)) return;
    const plays = pruneSeals(b, legalActions(b)).filter((a): a is Play => a.type === 'play');
    // 先展开能精准防御的走法，节点用完时不至于漏掉。
    const precise = (action: Play) => {
      const id = b.hand.find((card) => card.uid === action.uid)!.id;
      const time = cardTime(b, id);
      return time > 0 && cardDef(id).kind === 'guard' && preciseAt(b, b.cursor + time) ? 1 : 0;
    };
    plays.sort((x, y) => precise(y) - precise(x));
    for (const action of plays) {
      if (nodes >= NODE_LIMIT) return;
      const next = cloneBattle(b);
      applyAction(next, action);
      nodes++;
      const nextSteps = [...steps, action];
      if (next.outcome !== 'ongoing') {
        consider(next, nextSteps);
        continue;
      }
      const key = stateKey(next);
      if (seen.has(key)) continue;
      seen.add(key);
      visit(next, nextSteps);
    }
  };
  visit(start, []);
  return { path, score };
}

function planRound(root: Battle, options: PlannerOptions): Action[] {
  const mode = options.evolve ?? 'search';
  const evolved = canEvolve(root) && mode !== 'never' ? cloneBattle(root) : null;
  if (!evolved) return search(root, root, options).path;
  // 进化不耗时且只持续本回合，要用就在回合开始时用。
  applyAction(evolved, { type: 'evolve' });
  const withForm = search(root, evolved, options);
  const evolvePath: Action[] = [{ type: 'evolve' }, ...withForm.path];
  if (mode === 'asap') return evolvePath;
  const plain = search(root, root, options);
  return withForm.score > plain.score ? evolvePath : plain.path;
}

/** 这张牌打出去能不能推进这条路线的进化条件。 */
const SERVES: Record<Goal['stat'], (def: CardDef) => boolean> = {
  precise: (def) => def.kind === 'guard' && def.time > 0,
  burnCards: (def) => !!def.burn,
  sealCards: (def) => !!def.seal,
  delayCards: (def) => (def.delay ?? 0) > 0,
  bloodCards: isBlood,
  cancelled: (def) => (def.delay ?? 0) > 0 || (def.impact ?? 1) > 1 || !!def.steal,
  spent: (def) => !!(def.spend || def.charge),
  rushBond: (def) => def.kind === 'guard' && def.time > 0,
};
/** 有意往某条路线打时，回合结束优先留下用得上的牌。 */
function keepFor(b: Battle, aim: RouteId) {
  const { goal } = ROUTES[aim];
  const wanted = b.hand.filter((card) => goal && SERVES[goal.stat](cardDef(card.id)));
  return [...new Set([...wanted.map((card) => card.uid), ...defaultKeep(b)])].slice(
    0,
    keepLimit(b),
  );
}

/**
 * 规划：每回合开始时算好整回合的走法并依次执行。回合内没有随机，执行结果与搜索一致。
 * 给了 depth 时只看得到眼前几张牌，每打一张重新想，比较接近真人。
 */
export function makePlanner(options: PlannerOptions = {}): Policy {
  let queue: Action[] = [];
  // 犯错用独立的随机序列，不影响对局本身的随机数。
  let noise = 0x9e3779b9;
  let stamp = '';
  let lapsed = false;
  return (b) => {
    const now = `${b.rng}:${b.round}`;
    if (now !== stamp) {
      stamp = now;
      queue = [];
      noise = (Math.imul(1664525, noise) + 1013904223) >>> 0;
      lapsed = noise / 4294967296 < (options.lapse ?? 0);
    }
    if (lapsed) return casual(b);
    if (!queue.length) queue = planRound(b, options);
    const next = queue.shift()!;
    if (options.depth) queue = [];
    if (options.aim && next.type === 'end') return { ...next, keep: keepFor(b, options.aim) };
    return next;
  };
}

export interface Bot {
  id: string;
  name: string;
  make: () => Policy;
}
export const BOTS: Bot[] = [
  { id: 'casual', name: '随手打', make: () => casual },
  { id: 'pair', name: '只想两张', make: () => makePlanner({ depth: 2, evolve: 'asap' }) },
  { id: 'lapse', name: '三成回合随手打', make: () => makePlanner({ lapse: 0.3 }) },
  { id: 'planner', name: '规划', make: () => makePlanner() },
  { id: 'evolveAsap', name: '规划·够羁绊就进化', make: () => makePlanner({ evolve: 'asap' }) },
  { id: 'evolveNever', name: '规划·从不进化', make: () => makePlanner({ evolve: 'never' }) },
  { id: 'bond3', name: '规划·羁绊估值 3', make: () => makePlanner({ bondWeight: 3 }) },
  { id: 'bond8', name: '规划·羁绊估值 8', make: () => makePlanner({ bondWeight: 8 }) },
];
