// 对照脚本。它们只读取公开信息：本回合的时间轴、手牌与场面，不偷看牌序。
import {
  applyAction,
  BOND_CARRY,
  cardEffect,
  cloneBattle,
  finishRound,
  formSkill,
  legalActions,
  RULES,
  upkeep,
} from '../game/battle';
import type { Action, Battle, Effect, Policy } from '../game/types';

const effectOf = (b: Battle, action: Action): Effect | undefined => {
  if (action.type === 'play') {
    const card = b.hand.find((c) => c.uid === action.uid);
    return card ? cardEffect(b, card.id) : undefined;
  }
  return action.type === 'skill' ? formSkill(b) : undefined;
};

/** 不考虑时机的名义伤害：只看牌面数字。 */
function nominalDamage(b: Battle, action: Action, effect: Effect) {
  if (!effect.damage) return 0;
  const base = effect.damage * (effect.hits ?? 1);
  if (effect.all) return base * b.enemies.filter((e) => e.hp > 0).length;
  const target =
    'target' in action && action.target !== undefined ? b.enemies[action.target] : null;
  return base + (effect.detonate && target ? target.burn * effect.detonate : 0);
}

const pendingDamage = (b: Battle) =>
  b.enemies
    .filter((e) => e.hp > 0)
    .map((e) =>
      e.actions
        .filter((a) => a.state === 'pending' && a.damage)
        .map((a) => ({ at: a.at, damage: (a.damage! + e.strength) * (a.hits ?? 1) })),
    );
/** 本回合时间轴上尚未结算的敌方伤害总和。 */
const incoming = (b: Battle) =>
  pendingDamage(b)
    .flat()
    .reduce((total, action) => total + action.damage, 0);
/** 此刻进化能打断的伤害：每个敌人下一个尚未结算的行动。 */
export const burstValue = (b: Battle) =>
  b.enemies
    .filter((e) => e.hp > 0)
    .map((e) => e.actions.filter((a) => a.state === 'pending').sort((x, y) => x.at - y.at)[0])
    .reduce(
      (total, a, i) =>
        total +
        (a?.damage
          ? (a.damage + b.enemies.filter((e) => e.hp > 0)[i].strength) * (a.hits ?? 1)
          : 0),
      0,
    );

function greedyAction(b: Battle, actions: Action[]): Action {
  if (actions.some((a) => a.type === 'evolve')) return { type: 'evolve' };
  let best: Action | null = null;
  let bestScore = 0;
  let fallback: Action | null = null;
  let fallbackShield = -1;
  for (const action of actions) {
    const effect = effectOf(b, action);
    if (!effect) continue;
    const damage = nominalDamage(b, action, effect);
    if (damage > 0) {
      // 伤害相同时优先打生命最低的目标。
      const hp =
        'target' in action && action.target !== undefined ? b.enemies[action.target].hp : 0;
      const score = damage * 1000 - hp;
      if (score > bestScore) [best, bestScore] = [action, score];
    } else if ((effect.shield ?? 0) > fallbackShield) {
      [fallback, fallbackShield] = [action, effect.shield ?? 0];
    }
  }
  return best ?? fallback ?? { type: 'end' };
}

/** 贪心：能进化就进化，然后按牌面伤害从高到低出牌，打不出伤害才出其他牌。从不加速。 */
export const greedy: Policy = (b) => greedyAction(b, legalActions(b));

/** 防守贪心：本回合还有打不住的伤害时先举盾，不看时机；其余同贪心。 */
export const guardGreedy: Policy = (b) => {
  const actions = legalActions(b);
  if (b.block < incoming(b)) {
    const guards = actions
      .map((action) => ({ action, shield: effectOf(b, action)?.shield ?? 0 }))
      .filter((entry) => entry.shield > 0)
      .sort((x, y) => y.shield - x.shield);
    if (guards.length) return guards[0].action;
  }
  return greedyAction(b, actions);
};

/** 规划脚本对「打完这一回合后的局面」的估值。 */
function evaluate(root: Battle, b: Battle, bondWeight: number) {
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
    score += e.burn * 2.5;
    // 冲击跨回合保留，离破绽越近越值钱。
    if (!e.broken) score += e.poiseMax - e.poise;
  });
  score += b.bond * bondWeight;
  // 下回合付得起维持费，形态才算留得住。
  if (RULES.duration ? b.formRounds > 1 : b.bond + 1 >= upkeep(b.stage)) score += b.stage * 5;
  return score;
}

const stateKey = (b: Battle) =>
  [
    b.cursor,
    b.hp,
    b.block,
    b.bond,
    b.stage,
    b.rally,
    +b.haste,
    +b.skillUsed,
    +b.skillFree,
    +b.burnedThisRound,
    b.hand
      .map((c) => c.id)
      .sort()
      .join(','),
    b.enemies
      .map(
        (e) =>
          `${e.hp}/${e.block}/${e.poise}/${e.burn}/${e.strength}/${+e.broken}${+e.guarding}/${e.actions.map((a) => a.state[0]).join('')}`,
      )
      .join(';'),
  ].join('|');

/** 单回合搜索的节点上限，超过后只评估已展开的走法。 */
const NODE_LIMIT = 8000;

/** 规划脚本对每点羁绊的估值。 */
export const BOND_WEIGHT = 2;

export interface PlannerOptions {
  bondWeight?: number;
  /** 进化时机：不给则由搜索决定；给出函数时，回合开始满足条件就进化，搜索不再考虑进化。 */
  evolve?: (b: Battle) => boolean;
  /** 加速的用法：free 由搜索决定，never 从不用，always 有羁绊就用。 */
  haste?: 'free' | 'never' | 'always';
  /** 每回合有该概率不做规划，改用防守贪心，用来近似会犯错的玩家。 */
  lapse?: number;
}

/** 穷举本回合内的出牌顺序、目标、进化与加速时机，取回合结束时估值最高的走法。 */
function planRound(root: Battle, options: PlannerOptions): Action[] {
  const legal = legalActions(root);
  if (options.evolve && legal.some((action) => action.type === 'evolve') && options.evolve(root))
    return [{ type: 'evolve' }];
  if (options.haste === 'always' && legal.some((action) => action.type === 'haste'))
    return [{ type: 'haste' }];
  let best: Action[] = [{ type: 'end' }];
  let bestScore = -Infinity;
  let nodes = 0;
  const seen = new Set<string>();
  const consider = (b: Battle, path: Action[]) => {
    const score = evaluate(root, b, options.bondWeight ?? BOND_WEIGHT);
    if (score > bestScore) [best, bestScore] = [path, score];
  };
  const skip = (action: Action) =>
    action.type === 'end' ||
    (action.type === 'evolve' && !!options.evolve) ||
    (action.type === 'haste' && (options.haste ?? 'free') !== 'free');
  const visit = (b: Battle, path: Action[]) => {
    const ended = cloneBattle(b);
    finishRound(ended);
    consider(ended, [...path, { type: 'end' }]);
    if (nodes >= NODE_LIMIT) return;
    for (const action of legalActions(b)) {
      if (skip(action)) continue;
      const next = cloneBattle(b);
      applyAction(next, action);
      nodes++;
      const nextPath = [...path, action];
      if (next.outcome !== 'ongoing') {
        consider(next, nextPath);
        continue;
      }
      const key = stateKey(next);
      if (seen.has(key)) continue;
      seen.add(key);
      visit(next, nextPath);
    }
  };
  visit(root, []);
  return best;
}

/** 规划：每回合开始时算好整回合的走法并依次执行。回合内没有随机，执行结果与搜索一致。 */
export function makePlanner(options: PlannerOptions = {}): Policy {
  let queue: Action[] = [];
  // 犯错用独立的随机序列，不影响对局本身的随机数。
  let noise = 0x9e3779b9;
  let lapsedRound = -1;
  let stamp = '';
  return (b) => {
    const now = `${b.rng}:${b.round}`;
    if (options.lapse && now !== stamp) {
      stamp = now;
      noise = (Math.imul(1664525, noise) + 1013904223) >>> 0;
      lapsedRound = noise / 4294967296 < options.lapse ? b.round : -1;
      queue = [];
    }
    if (lapsedRound === b.round) return guardGreedy(b);
    if (!queue.length) queue = planRound(b, options);
    return queue.shift()!;
  };
}

export interface Bot {
  id: string;
  name: string;
  make: () => Policy;
  /** 对照组：只用来检验某条规则是否产生决策，不属于主对照。 */
  ablation?: boolean;
}
export const BOTS: Bot[] = [
  { id: 'greedy', name: '贪心', make: () => greedy },
  { id: 'guardGreedy', name: '防守贪心', make: () => guardGreedy },
  { id: 'lapse', name: '规划·三成回合凭直觉', make: () => makePlanner({ lapse: 0.3 }) },
  { id: 'planner', name: '规划', make: () => makePlanner() },
  ...[3, 4, 6, 8].map((weight): Bot => ({
    id: `bond${weight}`,
    name: `羁绊估值 ${weight}`,
    make: () => makePlanner({ bondWeight: weight }),
    ablation: true,
  })),
  {
    id: 'evolveNever',
    name: '进化·从不',
    make: () => makePlanner({ evolve: () => false }),
    ablation: true,
  },
  {
    id: 'evolveAsap',
    name: '进化·一有机会就进化',
    make: () => makePlanner({ evolve: () => true }),
    ablation: true,
  },
  {
    id: 'evolveBurst12',
    name: '进化·能打断 12 伤害才进化',
    make: () => makePlanner({ evolve: (b) => burstValue(b) >= 12 }),
    ablation: true,
  },
  {
    id: 'evolveBurst20',
    name: '进化·能打断 20 伤害才进化',
    make: () => makePlanner({ evolve: (b) => burstValue(b) >= 20 }),
    ablation: true,
  },
  {
    id: 'evolveHold',
    name: '进化·攒够能到最高阶段才进化',
    make: () => makePlanner({ evolve: (b) => b.bond >= 3 * (b.maxStage - b.stage) }),
    ablation: true,
  },
  {
    id: 'hasteNever',
    name: '加速·从不',
    make: () => makePlanner({ haste: 'never' }),
    ablation: true,
  },
  {
    id: 'hasteAlways',
    name: '加速·有羁绊就用',
    make: () => makePlanner({ haste: 'always' }),
    ablation: true,
  },
];
