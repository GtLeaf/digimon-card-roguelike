// 脚本模拟一整局：与界面共用 session 流程。打法（bot）与组牌（builder）分开，便于单独对照。
import { baseId, cardDef, GAUNTLET, isUpgraded, PARTNERS } from '../game/content';
import {
  campRest,
  campTrain,
  enterRoute,
  forfeit,
  newSession,
  openRoutes,
  ROUND_CAP,
  sessionAct,
  takeLoot,
  takeReward,
} from '../game/session';
import type { BattleRecord, Session } from '../game/session';
import type { PartnerId, RouteId } from '../game/types';
import { BOTS, makePlanner } from './bots';

export interface Pick {
  id: string;
  replace?: string;
}
export interface Builder {
  id: string;
  name: string;
  reward: (s: Session, rand: () => number) => Pick | null;
  /** 营地升级哪张牌；返回 null 表示休息。 */
  camp: (s: Session, rand: () => number) => string | null;
  /** 掉落的敌人牌带哪张；返回 null 表示都不要。 */
  loot: (s: Session, rand: () => number) => string | null;
}

/**
 * 懂行玩家的选牌顺序，来自「随机组牌」对照里每张牌对通关率的提升（npm run sim -- --suite cards）。
 * 数值调整后需要重新测量。
 */
// prettier-ignore
export const CARD_VALUES: Record<string, number> = {
  cannon: 3, mend: 3, wall: 2, ram: 0, brace: -2, flurry: -2, sweep: -3, step: -3, roar: -3, rush: -4, royal: 5, lance: 3, aegis: 1, riposte: 1, bulwark: 0, bash: 0, verdict: 0, holylight: -2, stance: -3, provoke: -3, slumber: 7, barrier: 5, snare: 3, pipefox: 2, mist: 1, izuna: -1, ambush: -1, mirage: -2, bind: -2, drain: -3, ember: 8, heatwave: 8, devour: 5, doomsday: 3, magma: 2, detonate: 0, fangs: -1, hellfire: -2, overheat: -3, amplify: -4, array: 7, spear: 6, twinseal: 5, paper: 4, foxfire: 0, purify: 0, diamond: -1, yinyang: -2, release: -3, kagura: -6,
};

/**
 * 敌人牌的取舍顺序：前一个数是还有好几场要打时的提升，后一个只算首领战。
 * 来自「一直带着某一张」的对照（npm run sim -- --suite loot）。
 */
// prettier-ignore
export const LOOT_VALUES: Record<string, [run: number, boss: number]> = {
  club: [12, 3], vanish: [18, 5], scale: [14, 3], nibble: [11, 2], bastion: [12, 4], windup: [9, 1], web: [13, 3], deathclaw: [5, 5], overlord: [3, 3],
};

/** 每局对每张牌的个人偏好（±10），让脚本不会永远拿同一套牌。 */
function taste(seed: number, id: string) {
  let hash = seed >>> 0;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
  return ((hash >>> 8) % 21) - 10;
}

const starters = (s: Session) =>
  s.deck.filter((id) => cardDef(id).pool === 'starter' && !isUpgraded(id));
/** 换牌时先换谁：先换最基础的攻击牌，再换其他起始牌，最后才动自己选的牌。 */
const REPLACE_ORDER = ['claw', 'leaf', 'rock', 'guard', 'fireball', 'charm', 'shade'];
const replaceable = (s: Session) =>
  REPLACE_ORDER.find(
    (id) => starters(s).filter((card) => card === id).length > (id === 'guard' ? 2 : 0),
  );

export const BUILDERS: Builder[] = [
  { id: 'skip', name: '从不拿牌', reward: () => null, camp: () => null, loot: () => null },
  {
    id: 'random',
    name: '随机拿牌',
    reward: (s, rand) => {
      const options: (string | null)[] = [...s.offers, null];
      const id = options[Math.floor(rand() * options.length)];
      if (id === null) return null;
      // 同类换同类：否则攻击牌常常顶掉防御牌，量出来的是「少一张防御」而不是这张牌本身。
      const kind = cardDef(id).kind === 'guard' ? 'guard' : 'attack';
      const same = starters(s).filter(
        (card) => (cardDef(card).kind === 'guard') === (kind === 'guard'),
      );
      const pool = same.length ? same : starters(s);
      return { id, replace: pool[Math.floor(rand() * pool.length)] ?? s.deck[0] };
    },
    camp: () => null,
    loot: (s, rand) => s.drops[Math.floor(rand() * s.drops.length)],
  },
  {
    id: 'smart',
    name: '按价值拿牌',
    reward: (s) => {
      const value = (id: string) => (CARD_VALUES[id] ?? 0) + taste(s.seed, id);
      const id = [...s.offers].sort((x, y) => value(y) - value(x))[0];
      const replace = replaceable(s);
      if (value(id) < 0 || (!replace && !s.deck.includes(id))) return null;
      return { id, replace };
    },
    camp: () => null,
    loot: (s) => {
      const last = s.index === GAUNTLET.length - 2 ? 1 : 0;
      const value = (id: string) =>
        (LOOT_VALUES[baseId(id)]?.[last] ?? 0) * (isUpgraded(id) ? 1.4 : 1);
      const [best] = [...s.drops].sort((x, y) => value(y) - value(x));
      return !s.loot || value(best) > value(s.loot) ? best : null;
    },
  },
  {
    id: 'forge',
    name: '按价值拿牌，营地特训',
    reward: (s, rand) => BUILDERS[2].reward(s, rand),
    camp: (s) =>
      [...s.deck]
        .filter((id) => !isUpgraded(id))
        .sort((x, y) => (CARD_VALUES[y] ?? -1) - (CARD_VALUES[x] ?? -1))[0] ?? null,
    loot: (s, rand) => BUILDERS[2].loot(s, rand),
  },
];

export interface RunConfig {
  partner: PartnerId;
  route: RouteId;
  bot: string;
  builder: string;
  /** 一直带着这张敌人牌，不再换；null 为全程不带。不给则按掉落来。 */
  loot?: string | null;
  /** 从第几场起带着上面那张，默认第一场（0）。 */
  lootFrom?: number;
  /** 选路线之前按「只想两张」的打法去做这条路线的进化条件。 */
  aim?: RouteId;
}
export interface RunResult {
  seed: number;
  won: boolean;
  /** 获胜的战斗场数。 */
  cleared: number;
  hpEnd: number;
  deck: string[];
  /** 每次奖励给了哪些牌、拿了哪张。 */
  choices: { index: number; offers: string[]; taken: string | null }[];
  /** 选路线时，按进化条件开放了哪几条。 */
  open: RouteId[];
  /** 结束时带着的敌人牌。 */
  loot: string | null;
  battles: BattleRecord[];
}

export function simulateRun(seed: number, config: RunConfig): RunResult {
  const usual = BOTS.find((bot) => bot.id === config.bot)!.make();
  const aimed = config.aim && makePlanner({ depth: 2, evolve: 'asap', aim: config.aim });
  const builder = BUILDERS.find((entry) => entry.id === config.builder)!;
  let rng = (seed ^ 0x5bd1e995) >>> 0;
  const rand = () => {
    rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  const s = newSession(seed, config.partner);
  const lootFrom = config.lootFrom ?? 0;
  if (config.loot && !lootFrom) {
    s.loot = config.loot;
    s.battle!.hand.push({ uid: 0, id: config.loot });
  }
  const choices: RunResult['choices'] = [];
  let open: RouteId[] = [];
  while (s.phase !== 'won' && s.phase !== 'lost') {
    // 每场打完后 index 还指着刚打完的那场，下一场就是 lootFrom 时把牌交到手上。
    if (config.loot && s.phase !== 'battle' && s.index + 1 === lootFrom) s.loot = config.loot;
    if (s.phase === 'camp') {
      const upgrade = builder.camp(s, rand);
      if (!upgrade || !campTrain(s, upgrade)) campRest(s);
    } else if (s.phase === 'route') {
      open = openRoutes(s);
      // 每条路线都要量到，所以不看进化条件。
      enterRoute(s, config.route);
    } else if (s.phase === 'loot') {
      const id = config.loot === undefined ? builder.loot(s, rand) : null;
      if (!takeLoot(s, id)) throw Error('脚本选了没有掉落的敌人牌');
    } else if (s.phase === 'reward') {
      const pick = builder.reward(s, rand);
      choices.push({ index: s.index, offers: [...s.offers], taken: pick?.id ?? null });
      if (!takeReward(s, pick?.id ?? null, pick?.replace)) throw Error('脚本选了无效的奖励');
    } else if (s.battle!.round > ROUND_CAP) forfeit(s);
    else {
      const policy = !s.route && aimed ? aimed : usual;
      if (!sessionAct(s, policy(s.battle!))) throw Error('脚本给出了非法行动');
    }
  }
  const cleared = s.records.filter((battle) => battle.won).length;
  return {
    seed,
    won: cleared === GAUNTLET.length,
    cleared,
    hpEnd: s.hp,
    deck: s.deck,
    choices,
    open,
    loot: s.loot,
    battles: s.records,
  };
}

/** 全部搭档与路线的组合。 */
export const ALL_ROUTES = Object.values(PARTNERS).flatMap((partner) =>
  partner.routes.map((route) => ({ partner: partner.id, route })),
);
