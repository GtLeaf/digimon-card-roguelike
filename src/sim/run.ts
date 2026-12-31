// 脚本模拟一整局：与界面共用 session 流程。打法（bot）与组牌（builder）分开，便于单独对照。
import { baseId, cardDef, GAUNTLET, isUpgraded, PARTNERS, ROUTES } from '../game/content';
import {
  campRest,
  campTrain,
  enterRoute,
  forfeit,
  gainOf,
  newSession,
  openRoutes,
  ROUND_CAP,
  sessionAct,
  sproutsOf,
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
 * 依次是通用牌和五种能力牌；带路线前缀的是这条路线拿另一种能力的牌。数值调整后需要重新测量。
 */
// prettier-ignore
export const CARD_VALUES: Record<string, number> = {
  wall: 1, flurry: 1, brace: 0, mend: 0, ram: 0, cannon: -1, sweep: -2, step: -4, roar: -5, rush: -3,
  royal: 5, bulwark: 5, holylight: 1, aegis: 1, verdict: 1, lance: 0, bash: -2, riposte: -3, provoke: -3, stance: -3,
  ember: 7, magma: 7, doomsday: 5, devour: 2, heatwave: 2, fangs: 1, hellfire: 1, detonate: 1, amplify: 0, overheat: 1,
  spear: 6, paper: 6, diamond: 4, twinseal: 4, foxfire: 3, purify: 3, array: 3, kagura: 2, release: 0, yinyang: -1,
  barrier: 7, slumber: 4, izuna: 3, bind: 2, snare: 0, mist: -1, mirage: -1, pipefox: -1, ambush: -2, drain: -2,
  trick: 4, finale: 4, gale: 4, snatch: 4, darkclaw: 3, deathshot: 3, feast: 2, banquet: 1, veil: 0, reap: -1,
  'sakuya:ember': 2, 'sakuya:fangs': 2, 'sakuya:devour': 1, 'sakuya:amplify': 0, 'sakuya:hellfire': -2, 'sakuya:detonate': -3, 'sakuya:heatwave': -5, 'sakuya:overheat': -6, 'matador:overheat': -5, 'matador:ember': 0,
};

/**
 * 敌人牌的取舍顺序：前一个数是还有好几场要打时的提升，后一个只算首领战。
 * 来自「一直带着某一张」的对照（npm run sim -- --suite loot）。
 */
// prettier-ignore
export const LOOT_VALUES: Record<string, [run: number, boss: number]> = {
  club: [12, 3], vanish: [18, 5], scale: [14, 3], nibble: [11, 2], bastion: [12, 4], windup: [9, 1], web: [13, 3], deathclaw: [5, 5], overlord: [5, 5],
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
/** 换牌时按这个顺序换起始牌，数字是至少留下几张；还能长成特殊牌的另外留一张。自己选的牌不换。 */
const REPLACE_ORDER: [id: string, keep: number][] = [
  ['claw', 0],
  ['rock', 0],
  ['fireball', 0],
  ['charm', 0],
  ['shade', 0],
  ['night', 0],
  ['prank', 1],
  ['guard', 2],
  ['block', 1],
];
const replaceable = (s: Session) =>
  REPLACE_ORDER.find(
    ([id, keep]) =>
      starters(s).filter((card) => card === id).length >
      Math.max(keep, sproutsOf(s, id).length ? 1 : 0),
  )?.[0];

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
      // 以后能长成特殊牌的，多看重一点。
      const value = (id: string) =>
        (CARD_VALUES[`${s.route}:${id}`] ?? CARD_VALUES[id] ?? 0) +
        (sproutsOf(s, id).length ? 3 : 0) +
        taste(s.seed, id);
      const id = [...s.offers].sort((x, y) => value(y) - value(x))[0];
      const replace = replaceable(s);
      if (value(id) < 0 || (!replace && gainOf(s.deck, id).kind === 'new')) return null;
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
  /** 依次走哪几段路线。 */
  path: RouteId[];
  bot: string;
  builder: string;
  /** 一直带着这张敌人牌，不再换；null 为全程不带。不给则按掉落来。 */
  loot?: string | null;
  /** 从第几场起带着上面那张，默认第一场（0）。 */
  lootFrom?: number;
  /** 选路线之前按「只想两张」的打法去做这条路线的进化条件。 */
  aim?: RouteId;
  /** 从第几场（0 起）开始，把一张利爪换成这张牌，用来单独量它。 */
  plant?: { id: string; from: number };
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
  /** 每次选路线时，按进化条件开放了哪几条。 */
  open: RouteId[][];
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
  const open: RouteId[][] = [];
  while (s.phase !== 'won' && s.phase !== 'lost') {
    // 每场打完后 index 还指着刚打完的那场，下一场就是 lootFrom 时把牌交到手上。
    if (config.loot && s.phase !== 'battle' && s.index + 1 === lootFrom) s.loot = config.loot;
    if (s.phase === 'camp') {
      const upgrade = builder.camp(s, rand);
      if (!upgrade || !campTrain(s, upgrade)) campRest(s);
    } else if (s.phase === 'route') {
      open.push(openRoutes(s));
      // 每条路线都要量到，所以不看进化条件。
      enterRoute(s, config.path[s.path.length]);
    } else if (s.phase === 'loot') {
      const id = config.loot === undefined ? builder.loot(s, rand) : null;
      if (!takeLoot(s, id)) throw Error('脚本选了没有掉落的敌人牌');
    } else if (s.phase === 'reward') {
      const { plant } = config;
      if (plant && s.index + 1 === plant.from && s.picks === GAUNTLET[s.index].picks)
        s.deck[Math.max(0, s.deck.indexOf('claw'))] = plant.id;
      const pick = builder.reward(s, rand);
      choices.push({ index: s.index, offers: [...s.offers], taken: pick?.id ?? null });
      if (!takeReward(s, pick?.id ?? null, pick?.replace)) throw Error('脚本选了无效的奖励');
    } else if (s.battle!.round > ROUND_CAP) forfeit(s);
    else {
      const policy = aimed && s.path.length < config.path.length ? aimed : usual;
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

/** 从这条路线往下，每一种走到底的走法。 */
const walks = (route: RouteId): RouteId[][] =>
  ROUTES[route].next?.flatMap((next) => walks(next).map((rest) => [route, ...rest])) ?? [[route]];
/** 同一条路线可能有几种走到它的办法，名字里带上从哪里来。 */
const nameOf = (path: RouteId[], all: RouteId[][]) => {
  const last = path[path.length - 1];
  const shared = all.filter((other) => other[other.length - 1] === last).length > 1;
  return shared ? path.map((id) => ROUTES[id].tag).join('→') : ROUTES[last].tag;
};
/** 全部搭档与每一种走法；route 是最后走上的那条。 */
export const ALL_ROUTES = Object.values(PARTNERS).flatMap(({ id: partner, routes }) => {
  const paths = routes.flatMap(walks);
  return paths.map((path) => ({
    partner,
    path,
    route: path[path.length - 1],
    name: nameOf(path, paths),
  }));
});
/** 每一处要选路线的岔口：走到这里的那段路，和能选的几条。 */
export const FORKS = Object.values(PARTNERS).flatMap(({ id: partner, routes }) => [
  { partner, path: [] as RouteId[], routes },
  ...routes.flatMap((id) => {
    const { next } = ROUTES[id];
    return next ? [{ partner, path: [id], routes: next }] : [];
  }),
]);
