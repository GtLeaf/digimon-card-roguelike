// 脚本模拟一整局：与界面共用 session 流程。打法（bot）与组牌（builder）分开，便于单独对照。
import { cardDef, isUpgraded, PARTNERS, ROUTES, upgradable } from '../game/content';
import { eventOf } from '../game/events';
import {
  campRemove,
  campRest,
  campTrain,
  canChoose,
  chooseEvent,
  enterRoute,
  forfeit,
  gainOf,
  leaveEvent,
  newSession,
  openRoutes,
  ROUND_CAP,
  sessionAct,
  sproutsOf,
  takeBadge,
  takeReward,
  travel,
  waysOn,
} from '../game/session';
import type { StopKind } from '../game/journey';
import type { BattleRecord, Session } from '../game/session';
import type { PartnerId, RouteId } from '../game/types';
import { BOTS, makePlanner } from './bots';

export interface Builder {
  id: string;
  name: string;
  reward: (s: Session, rand: () => number) => string | null;
  /** 营地升级或移除哪张牌；返回 null 表示休息。 */
  camp: (s: Session) => { act: 'train' | 'remove'; id: string } | null;
}

/**
 * 懂行玩家的选牌顺序，来自「随机拿牌」对照里每张牌对通关率的提升（npm run sim -- --suite cards）。
 * 依次是通用牌和六种能力牌；带路线前缀的是这条路线拿另一种能力的牌。数值调整后需要重新测量。
 */
// prettier-ignore
export const CARD_VALUES: Record<string, number> = {
  wall: 5, brace: 1, mend: -1, flurry: -1, cannon: -1, ram: -2, step: -2, roar: -3, sweep: -4, rush: -6,
  bulwark: 3, verdict: 3, royal: 3, riposte: 3, provoke: 3, aegis: 3, stance: 2, holylight: 2, lance: -1, bash: -2,
  magma: 5, devour: 4, ember: 3, fangs: 2, overheat: 0, doomsday: 0, heatwave: -1, detonate: -1, amplify: -2, hellfire: -2,
  diamond: 5, spear: 5, foxfire: 3, paper: 2, purify: 2, array: 1, yinyang: 0, twinseal: 0, release: -2, kagura: -2,
  barrier: 8, slumber: 5, mist: 4, izuna: 2, mirage: 1, ambush: 1, snare: 1, pipefox: 0, bind: -1, drain: -4,
  veil: 5, feast: 5, deathshot: 5, finale: 4, darkclaw: 3, banquet: 1, gale: 1, snatch: 1, trick: -2, reap: -2,
  bats: 6, bloodfeast: 5, bloodmoon: 5, clot: 3, fang: 3, nightraid: 1, deathscream: 0, bloodwing: -1, torrent: -3, bloodrite: -5,
  vanish: 8, overlord: 7, bastion: 5, deathclaw: 4, web: 3, glare: 2, scale: 2, chime: 2, spore: 2, club: 2, leap: 2, lullaby: 2, icearrow: 2, prayer: 1, boulder: 1, zap: 1, nibble: 1, windup: 0,
  'sakuya:overheat': -10, 'sakuya:amplify': -14, 'sakuya:devour': -8, 'sakuya:fangs': -5, 'sakuya:heatwave': -4, 'sakuya:hellfire': -5, 'sakuya:detonate': -5,
  'blaster:amplify': -10, 'blaster:hellfire': -7, 'blaster:overheat': -4, 'blaster:heatwave': -4,
  'phantom:ambush': -9, 'phantom:bind': -5, 'phantom:trick': -4, 'megidra:amplify': -5, 'megidra:detonate': -3,
};

/** 每局对每张牌的个人偏好（±5），让脚本不会永远拿同一套牌。 */
function taste(seed: number, id: string) {
  let hash = seed >>> 0;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
  return ((hash >>> 8) % 11) - 5;
}

const starters = (s: Session) =>
  s.deck.filter((id) => cardDef(id).pool === 'starter' && !isUpgraded(id));
/** 按这个顺序拿掉起始牌，数字是至少留下几张；还能长成特殊牌的另外留一张。自己选的牌不拿掉。 */
const WEAKEST: [id: string, keep: number][] = [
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
const weakest = (s: Session) =>
  WEAKEST.find(
    ([id, keep]) =>
      starters(s).filter((card) => card === id).length >
      Math.max(keep, sproutsOf(s, id).length ? 1 : 0),
  )?.[0];

/** 最值得升级的一张。 */
const best = (s: Session) =>
  s.deck.filter(upgradable).sort((x, y) => (CARD_VALUES[y] ?? -9) - (CARD_VALUES[x] ?? -9))[0];
/** 新牌要比这个数更有用才拿：牌多了，好牌就轮得慢。升级和长成不占张数，不受限制。 */
const WORTH_ADDING = 2;
/** 生命多于这个比例，营地才舍得少回复一些。 */
const HEALTHY = 0.6;

const smart = (bar: number): Builder['reward'] => {
  return (s) => {
    // 以后能长成特殊牌的，多看重一点；不占张数的也是。
    const value = (id: string) =>
      (CARD_VALUES[`${s.route}:${id}`] ?? CARD_VALUES[id] ?? 0) +
      (sproutsOf(s, id).length ? 3 : 0) +
      (gainOf(s.deck, id).kind === 'new' ? -bar : 0) +
      taste(s.seed, id);
    const [id] = [...s.offers].sort((x, y) => value(y) - value(x));
    return value(id) < 0 ? null : id;
  };
};
const trim: Builder['camp'] = (s) => {
  const id = s.hp >= s.maxHp * HEALTHY ? weakest(s) : undefined;
  return id ? { act: 'remove', id } : null;
};

export const BUILDERS: Builder[] = [
  { id: 'skip', name: '从不拿牌', reward: () => null, camp: () => null },
  {
    id: 'random',
    name: '随机拿牌',
    reward: (s, rand) => [...s.offers, null][Math.floor(rand() * (s.offers.length + 1))],
    camp: () => null,
  },
  { id: 'smart', name: '按价值拿牌，营地移除', reward: smart(WORTH_ADDING), camp: trim },
  { id: 'rest', name: '按价值拿牌，营地休息', reward: smart(WORTH_ADDING), camp: () => null },
  {
    id: 'forge',
    name: '按价值拿牌，营地特训',
    reward: smart(WORTH_ADDING),
    camp: (s) => (s.hp >= s.maxHp * HEALTHY ? { act: 'train', id: best(s) } : null),
  },
  { id: 'greedy', name: '来者不拒，营地休息', reward: smart(-99), camp: () => null },
];

/**
 * 走哪一处：把往后到首领为止的路都看一遍，近的看得重。伤得重先找营地，伤得轻才去碰精英；
 * 其余按局内随机数挑。seek 是一心要去的那一种，用来单独量它值不值得。
 */
function wander(s: Session, rand: () => number, seek?: StopKind) {
  const health = s.hp / s.maxHp;
  const base = {
    camp: health < 0.7 ? 3 : 0.3,
    elite: health > 0.6 ? 1 : -1,
    event: 0.6,
    chest: 1.5,
    fight: 0.5,
    boss: 0,
  };
  const worth = (row: number, col: number): number => {
    const { kind, links } = s.map[row][col];
    const here = base[kind] + (kind === seek ? 50 : 0);
    return kind === 'boss' ? 0 : here + 0.7 * Math.max(...links.map((to) => worth(row + 1, to)));
  };
  const rated = waysOn(s).map((col) => ({ col, worth: worth(s.index + 1, col) + rand() }));
  return rated.sort((x, y) => y.worth - x.worth)[0].col;
}
/** 遇到事件：代价付得起就选第一项；要挑牌的和营地用同一套办法。 */
function decide(s: Session, builder: Builder) {
  const [first, second] = eventOf(s.event!.id).options;
  /** 至少留下四成生命；叫醒精英要更有把握。 */
  const safe = s.hp + (first.hp ?? 0) >= s.maxHp * (first.fight ? 0.7 : 0.4);
  const cardFor = (option: typeof first) => {
    if (option.pick === 'trade') return builder.id === 'skip' ? undefined : weakest(s);
    if (option.pick === 'remove' || option.pick === 'feed') return weakest(s);
    if (option.pick === 'train') return best(s);
    return '';
  };
  const wounded = s.hp < s.maxHp * 0.75;
  const order = eventOf(s.event!.id).id === 'spring' && !wounded ? [1, 0] : [0, 1];
  for (const i of order) {
    const option = i ? second : first;
    const card = cardFor(option);
    if ((i || safe) && canChoose(s, option) && card !== undefined && chooseEvent(s, i, card))
      return;
  }
  throw Error('事件没有能选的');
}

export interface RunConfig {
  partner: PartnerId;
  /** 依次走哪几段路线。 */
  path: RouteId[];
  bot: string;
  builder: string;
  /** 选路线之前按「只想两张」的打法去做这条路线的进化条件。 */
  aim?: RouteId;
  /** 一路上专门去找哪一种站。 */
  seek?: StopKind;
  /** 从第几站（0 起）开始，把一张利爪换成这张牌，用来单独量它。 */
  plant?: { id: string; from: number };
}
export interface RunResult {
  seed: number;
  won: boolean;
  /** 获胜的战斗场数。 */
  cleared: number;
  hpEnd: number;
  deck: string[];
  badges: string[];
  /** 每次奖励给了哪些牌、拿了哪张。 */
  choices: { index: number; offers: string[]; taken: string | null }[];
  /** 每次选路线时，按进化条件开放了哪几条。 */
  open: RouteId[][];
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
  const choices: RunResult['choices'] = [];
  const open: RouteId[][] = [];
  const { plant } = config;
  let planted = false;
  while (s.phase !== 'won' && s.phase !== 'lost') {
    if (plant && !planted && s.phase !== 'battle' && s.index + 1 >= plant.from) {
      planted = true;
      const slot = s.deck.indexOf('claw');
      s.deck.splice(Math.max(0, slot), slot < 0 ? 0 : 1, plant.id);
    }
    if (s.phase === 'map') travel(s, wander(s, rand, config.seek));
    else if (s.phase === 'event') {
      if (s.event!.said !== null) leaveEvent(s);
      else decide(s, builder);
    } else if (s.phase === 'camp') {
      const plan = builder.camp(s);
      if (!plan) campRest(s);
      else if (plan.act === 'train') campTrain(s, plan.id);
      else campRemove(s, plan.id);
    } else if (s.phase === 'route') {
      open.push(openRoutes(s));
      // 每条路线都要量到，所以不看进化条件。
      enterRoute(s, config.path[s.path.length]);
    } else if (s.phase === 'badge') {
      // 抽签似的挑，每一枚都量得到；不动用局内随机数，别的选择因此不变。
      takeBadge(s, s.medals[(seed + s.index) % s.medals.length]);
    } else if (s.phase === 'reward') {
      const pick = builder.reward(s, rand);
      choices.push({ index: s.index, offers: [...s.offers], taken: pick });
      if (!takeReward(s, pick)) throw Error('脚本选了无效的奖励');
    } else if (s.battle!.round > ROUND_CAP) forfeit(s);
    else {
      const policy = aimed && s.path.length < config.path.length ? aimed : usual;
      if (!sessionAct(s, policy(s.battle!))) throw Error('脚本给出了非法行动');
    }
  }
  const cleared = s.records.filter((battle) => battle.won).length;
  return {
    seed,
    won: s.phase === 'won',
    cleared,
    hpEnd: s.hp,
    deck: s.deck,
    badges: s.badges,
    choices,
    open,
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
