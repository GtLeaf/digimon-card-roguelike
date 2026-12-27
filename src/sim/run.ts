// 脚本模拟一整局：与界面共用 session 流程。打法（bot）与组牌（builder）分开，便于单独对照。
import { cardDef, GAUNTLET, isUpgraded, PARTNERS } from '../game/content';
import {
  campRest,
  campTrain,
  chooseRoute,
  forfeit,
  newSession,
  ROUND_CAP,
  sessionAct,
  takeReward,
} from '../game/session';
import type { BattleRecord, Session } from '../game/session';
import type { PartnerId, RouteId } from '../game/types';
import { BOTS } from './bots';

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
}

/**
 * 懂行玩家的选牌顺序，来自「随机组牌」对照里每张牌对通关率的提升（npm run sim -- --suite cards）。
 * 数值调整后需要重新测量。
 */
// prettier-ignore
export const CARD_VALUES: Record<string, number> = {
  wall: 6, mend: 5, flurry: 2, ram: 1, cannon: 1, roar: -1, rush: -3, step: -3, sweep: -3, brace: -4, bulwark: 5, royal: 4, aegis: 2, bash: 2, provoke: 1, riposte: 0, verdict: 0, stance: -1, lance: -2, holylight: -3, snare: 0, barrier: 7, mist: 6, slumber: 4, ambush: 1, bind: 1, mirage: 0, izuna: -1, drain: 0, pipefox: -2, ember: 6, devour: 6, hellfire: 6, magma: 4, heatwave: 3, detonate: 1, amplify: 0, doomsday: -1, overheat: -3, fangs: -5, twinseal: 7, paper: 5, array: 4, spear: 4, diamond: 2, foxfire: 1, release: 1, purify: -2, kagura: -3, yinyang: -3,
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
  { id: 'skip', name: '从不拿牌', reward: () => null, camp: () => null },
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
  },
  {
    id: 'forge',
    name: '按价值拿牌，营地特训',
    reward: (s, rand) => BUILDERS[2].reward(s, rand),
    camp: (s) =>
      [...s.deck]
        .filter((id) => !isUpgraded(id))
        .sort((x, y) => (CARD_VALUES[y] ?? -1) - (CARD_VALUES[x] ?? -1))[0] ?? null,
  },
];

export interface RunConfig {
  partner: PartnerId;
  route: RouteId;
  bot: string;
  builder: string;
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
  battles: BattleRecord[];
}

export function simulateRun(seed: number, config: RunConfig): RunResult {
  const policy = BOTS.find((bot) => bot.id === config.bot)!.make();
  const builder = BUILDERS.find((entry) => entry.id === config.builder)!;
  let rng = (seed ^ 0x5bd1e995) >>> 0;
  const rand = () => {
    rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  const s = newSession(seed, config.partner);
  const choices: RunResult['choices'] = [];
  while (s.phase !== 'won' && s.phase !== 'lost') {
    if (s.phase === 'camp') {
      const upgrade = builder.camp(s, rand);
      if (!upgrade || !campTrain(s, upgrade)) campRest(s);
    } else if (s.phase === 'route') {
      if (!chooseRoute(s, config.route)) throw Error('路线不属于这位搭档');
    } else if (s.phase === 'reward') {
      const pick = builder.reward(s, rand);
      choices.push({ index: s.index, offers: [...s.offers], taken: pick?.id ?? null });
      if (!takeReward(s, pick?.id ?? null, pick?.replace)) throw Error('脚本选了无效的奖励');
    } else if (s.battle!.round > ROUND_CAP) forfeit(s);
    else if (!sessionAct(s, policy(s.battle!))) throw Error('脚本给出了非法行动');
  }
  const cleared = s.records.filter((battle) => battle.won).length;
  return {
    seed,
    won: cleared === GAUNTLET.length,
    cleared,
    hpEnd: s.hp,
    deck: s.deck,
    choices,
    battles: s.records,
  };
}

/** 全部搭档与路线的组合。 */
export const ALL_ROUTES = Object.values(PARTNERS).flatMap((partner) =>
  partner.routes.map((route) => ({ partner: partner.id, route })),
);
