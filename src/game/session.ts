// 一局旅途的流程状态：战斗、敌人牌、抽牌奖励、选择进化路线、营地、结算。界面与模拟脚本共用。
// 牌组固定 12 张：拿新牌必须换掉一张旧牌，抽到已有的牌则升级它。敌人牌另占一个位置。
import { applyAction, BOND_CARRY, startBattle } from './battle';
import type { Trace } from './battle';
import {
  baseId,
  cardDef,
  GAUNTLET,
  isUpgraded,
  lootOf,
  PARTNERS,
  PLAYER_MAX_HP,
  poolCards,
  ROUTE_AFTER,
  ROUTES,
  stageEnemy,
} from './content';
import type { Action, Battle, BattleStats, PartnerId, RouteId } from './types';

export const REWARD_CHOICES = 3;

export interface BattleRecord extends BattleStats {
  label: string;
  enemies: string[];
  won: boolean;
  hpBefore: number;
}

export type Phase = 'camp' | 'battle' | 'loot' | 'reward' | 'route' | 'won' | 'lost';

export interface Session {
  seed: number;
  partner: PartnerId;
  route: RouteId | null;
  /** 当前所在的关卡下标。 */
  index: number;
  phase: Phase;
  deck: string[];
  /** 带着的敌人牌，最多一张。 */
  loot: string | null;
  /** 刚掉落、还没决定要不要带上的敌人牌。 */
  drops: string[];
  hp: number;
  maxHp: number;
  /** 带入下一场的羁绊。 */
  bond: number;
  /** 每场的敌人，开局时按种子一次抽完。 */
  plan: string[][];
  /** 当前可选的奖励牌。 */
  offers: string[];
  /** 本场还能抽几次奖励，包括当前这次。 */
  picks: number;
  battle: Battle | null;
  records: BattleRecord[];
}

/** 由种子和用途派生独立的随机序列，前面的选择不会影响后面的抽取。 */
function randomFrom(seed: number, salt: number) {
  let rng = (Math.imul(seed ^ (salt * 0x9e3779b9), 2654435761) + salt) >>> 0;
  return () => {
    rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
    return rng / 4294967296;
  };
}

function enterStage(s: Session) {
  if (GAUNTLET[s.index].camp) {
    s.phase = 'camp';
    s.battle = null;
    return;
  }
  beginBattle(s);
}

function beginBattle(s: Session) {
  s.phase = 'battle';
  s.battle = startBattle({
    seed: (Math.imul(s.seed, 2654435761) + Math.imul(s.index + 1, 40503)) >>> 0,
    deck: s.deck,
    enemies: s.plan[s.index].map((id) => stageEnemy(id, GAUNTLET[s.index])),
    hp: s.hp,
    maxHp: s.maxHp,
    partner: s.partner,
    route: s.route,
    tier: GAUNTLET[s.index].tier,
    bond: s.bond,
    loot: s.loot,
  });
}

export function newSession(seed: number, partner: PartnerId): Session {
  const rand = randomFrom(seed, 1);
  const s: Session = {
    seed,
    partner,
    route: null,
    index: 0,
    phase: 'battle',
    deck: [...PARTNERS[partner].deck],
    loot: null,
    drops: [],
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    bond: 0,
    plan: GAUNTLET.map((stage) => stage.encounters[Math.floor(rand() * stage.encounters.length)]),
    offers: [],
    picks: 0,
    battle: null,
    records: [],
  };
  enterStage(s);
  return s;
}

/**
 * 抽取奖励：选定路线前全部来自通用池，之后两张路线牌、一张通用牌。
 * 已升级的牌不再出现；同一场连抽两次时，第二次不重复第一次给过的牌。
 */
function drawOffers(s: Session) {
  const rand = randomFrom(s.seed, 100 + s.index * 10 + s.picks);
  const shown = s.offers;
  const pick = (pool: string[], count: number) => {
    const left = pool.filter((id) => !s.deck.includes(`${id}+`) && !shown.includes(id));
    const picked: string[] = [];
    while (picked.length < count && left.length)
      picked.push(...left.splice(Math.floor(rand() * left.length), 1));
    return picked;
  };
  const routeCards = s.route ? pick(poolCards(s.route), REWARD_CHOICES - 1) : [];
  return [...routeCards, ...pick(poolCards('common'), REWARD_CHOICES - routeCards.length)];
}

/** 回合数超过该值视为僵持并判负，只用于脚本模拟。 */
export const ROUND_CAP = 30;

function closeBattle(s: Session, won: boolean) {
  const battle = s.battle!;
  s.records.push({
    ...battle.stats,
    label: GAUNTLET[s.index].label,
    enemies: s.plan[s.index],
    won,
    hpBefore: s.hp,
  });
  s.hp = battle.hp;
  if (!won) {
    s.phase = 'lost';
    return;
  }
  s.bond = Math.min(BOND_CARRY, battle.bond);
  if (s.index === GAUNTLET.length - 1) {
    s.phase = 'won';
    return;
  }
  // 再次掉落已经带着的那张，就是它的升级版；升级过的不再给。
  s.drops = [...new Set(battle.drops.map((enemy) => lootOf(enemy)!))]
    .map((id) => (s.loot && baseId(s.loot) === id ? `${id}+` : id))
    .filter((id) => id !== s.loot);
  if (s.drops.length) s.phase = 'loot';
  else openRewards(s);
}

function openRewards(s: Session) {
  s.phase = 'reward';
  s.picks = GAUNTLET[s.index].picks;
  s.offers = drawOffers(s);
}

/** 带上一张掉落的敌人牌，换掉原来带的；null 表示不要。 */
export function takeLoot(s: Session, id: string | null): boolean {
  if (s.phase !== 'loot' || (id !== null && !s.drops.includes(id))) return false;
  if (id !== null) s.loot = id;
  s.drops = [];
  openRewards(s);
  return true;
}

function leaveReward(s: Session) {
  s.offers = [];
  if (s.index === ROUTE_AFTER && !s.route) {
    s.phase = 'route';
    return;
  }
  s.index++;
  enterStage(s);
}

/** 战斗中执行一个行动；战斗结束时自动进入奖励或结算。onEvent 逐条接收结算经过。 */
export function sessionAct(s: Session, action: Action, onEvent: Trace | null = null): boolean {
  if (s.phase !== 'battle' || !s.battle) return false;
  if (!applyAction(s.battle, action, onEvent)) return false;
  if (s.battle.outcome !== 'ongoing') closeBattle(s, s.battle.outcome === 'won');
  return true;
}

/** 脚本模拟用：把僵持的战斗判负。 */
export function forfeit(s: Session) {
  if (s.phase === 'battle' && s.battle) closeBattle(s, false);
}

/** 牌组按卡牌基本顺序排列，同名牌相邻。 */
const sortDeck = (deck: string[]) =>
  deck.sort((x, y) => {
    const [a, b] = [cardDef(x), cardDef(y)];
    const kinds = ['attack', 'guard', 'skill'];
    return (
      kinds.indexOf(a.kind) - kinds.indexOf(b.kind) ||
      a.time - b.time ||
      (x < y ? -1 : x > y ? 1 : 0)
    );
  });

/** 拿一张奖励牌：已有同名牌时升级它，否则换掉 replace 指定的牌；id 为 null 表示跳过。 */
export function takeReward(s: Session, id: string | null, replace?: string): boolean {
  if (s.phase !== 'reward') return false;
  if (id !== null) {
    if (!s.offers.includes(id)) return false;
    const owned = s.deck.indexOf(id);
    if (owned >= 0) s.deck[owned] = `${id}+`;
    else {
      const slot = replace === undefined ? -1 : s.deck.indexOf(replace);
      if (slot < 0) return false;
      s.deck[slot] = id;
    }
    sortDeck(s.deck);
  }
  s.picks--;
  if (s.picks > 0) s.offers = drawOffers(s);
  else leaveReward(s);
  return true;
}

/** 一条路线的进化条件做到了多少。now 为正在打的这一场，它结束前还没记进 records。 */
export function growth(records: BattleStats[], id: RouteId, now?: BattleStats) {
  const { stat, count } = ROUTES[id].goal;
  // 旧存档里没有这几项计数，按 0 算。
  const done = [...records, ...(now ? [now] : [])].reduce((n, stats) => n + (stats[stat] ?? 0), 0);
  return Math.min(count, done);
}
/** 能选的路线：条件做满的都可以；一条都没做满时，开放最接近的。 */
export function openRoutes(s: Session): RouteId[] {
  const { routes } = PARTNERS[s.partner];
  // v0.7.0 打到一半的对局没数过这些牌，不该因此少一条路。
  if (s.records.some((record) => record.burnCards === undefined)) return routes;
  const share = (id: RouteId) => growth(s.records, id) / ROUTES[id].goal.count;
  const best = Math.max(...routes.map(share));
  return routes.filter((id) => share(id) === best);
}

export function chooseRoute(s: Session, id: RouteId): boolean {
  if (s.phase !== 'route' || !openRoutes(s).includes(id)) return false;
  enterRoute(s, id);
  return true;
}
/** 走上一条路线：两张起始攻击牌换成该路线的核心牌。模拟脚本直接调用，不看进化条件。 */
export function enterRoute(s: Session, id: RouteId) {
  const route = ROUTES[id];
  s.route = id;
  for (const card of route.core) {
    // 起始攻击牌可能已被换掉，此时顶替第一张同类起始牌。
    let slot = s.deck.findIndex((owned) => baseId(owned) === route.replaces);
    if (slot < 0) slot = s.deck.findIndex((owned) => cardDef(owned).pool === 'starter');
    s.deck[Math.max(0, slot)] = card;
  }
  sortDeck(s.deck);
  s.index++;
  enterStage(s);
}

/** 营地里某个选择实际能回复的生命，不超过上限。 */
export const campHeal = (s: Session, choice: 'rest' | 'train') =>
  Math.min(s.maxHp - s.hp, Math.ceil(s.maxHp * (GAUNTLET[s.index].camp?.[choice] ?? 0)));
/** 营地二选一：休息多回复一些生命，或特训少回复一些、升级一张牌。 */
export function campRest(s: Session): boolean {
  if (s.phase !== 'camp') return false;
  s.hp += campHeal(s, 'rest');
  beginBattle(s);
  return true;
}
export function campTrain(s: Session, id: string): boolean {
  const slot = s.deck.indexOf(id);
  if (s.phase !== 'camp' || slot < 0 || isUpgraded(id)) return false;
  s.hp += campHeal(s, 'train');
  s.deck[slot] = `${id}+`;
  sortDeck(s.deck);
  beginBattle(s);
  return true;
}
