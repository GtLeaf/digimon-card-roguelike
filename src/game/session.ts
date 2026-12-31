// 一局旅途的流程状态：战斗、敌人牌、选择进化路线、抽牌奖励、营地、结算。界面与模拟脚本共用。
// 牌组固定 12 张：新牌换掉一张旧牌，特殊牌由指定的牌长成，抽到已有的牌则升级它。敌人牌另占一个位置。
import { applyAction, BOND_CARRY, startBattle } from './battle';
import type { Trace } from './battle';
import {
  abilitiesOf,
  baseId,
  cardDef,
  evolvedForm,
  GAUNTLET,
  growsInto,
  isUpgraded,
  lootOf,
  PARTNERS,
  PLAYER_MAX_HP,
  nextRoutes,
  poolCards,
  routeForms,
  ROUTES,
  routesFrom,
  stageEnemy,
} from './content';
import type { Ability, Action, Battle, BattleStats, Effect, PartnerId, RouteId } from './types';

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
  /** 眼下走的这一段路线。 */
  route: RouteId | null;
  /** 走过的每一段路线，最后一段就是 route。 */
  path: RouteId[];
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
    path: [],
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

/** 拿到一张奖励牌会怎样：升级已有的、由另一张长成，或者新加入一张。 */
export interface Gain {
  kind: 'upgrade' | 'grow' | 'new';
  /** 实际进牌组的那张。 */
  id: string;
  /** 被它换掉的牌；新牌由玩家挑，不写。 */
  from?: string;
}
export function gainOf(deck: string[], id: string): Gain {
  if (deck.includes(id)) return { kind: 'upgrade', id: `${id}+`, from: id };
  const { base } = cardDef(id);
  // 升级过的底牌优先，长成之后仍是升级过的。
  if (base && deck.includes(`${base}+`)) return { kind: 'grow', id: `${id}+`, from: `${base}+` };
  if (base && deck.includes(base)) return { kind: 'grow', id, from: base };
  return { kind: 'new', id };
}

/** 现在会的能力：上一段会的，有些能带到这一段来。 */
export function skillsOf({ partner, route, path }: Pick<Session, 'partner' | 'route' | 'path'>) {
  const before = path.slice(0, -1).flatMap((id) => ROUTES[id].abilities);
  const kept = route ? (ROUTES[route].keeps ?? []).filter((id) => before.includes(id)) : [];
  return [...abilitiesOf(partner, route), ...kept];
}

/** 牌组里的这张牌还能长成哪些特殊牌：能力对得上，而且还没长出来。还要再选路线时，选得到的都算。 */
export function sproutsOf(s: Session, id: string) {
  const ahead = routesFrom(nextRoutes(s.partner, s.route)).filter((id) => !ROUTES[id].secret);
  const pools: string[] = ahead.length
    ? ahead.flatMap((route) => ROUTES[route].abilities)
    : skillsOf(s);
  return growsInto(id).filter(
    (special) =>
      pools.includes(cardDef(special).pool) && !s.deck.some((owned) => baseId(owned) === special),
  );
}

/** 要靠别的牌先给出灼烧、符印或推迟才有用的效果。 */
const LEANS: [effect: keyof Effect, on: 'burn' | 'seal' | 'delay'][] = [
  ['detonate', 'burn'],
  ['burnDamage', 'burn'],
  ['burnShield', 'burn'],
  ['burnDouble', 'burn'],
  ['burningBonus', 'burn'],
  ['devour', 'burn'],
  ['release', 'seal'],
  ['firedDamage', 'seal'],
  ['sealBoost', 'seal'],
  ['sealShield', 'seal'],
  ['delayDamage', 'delay'],
  ['delayShield', 'delay'],
];
/** 牌组里有没有东西配得上这张牌：引爆要先有灼烧，解印要先有符印。 */
const fits = (deck: string[], id: string) =>
  LEANS.every(
    ([effect, on]) =>
      !cardDef(id)[effect] || [id, ...deck].some((card) => (cardDef(card)[on] ?? 0) > 0),
  );

/** 奖励按下一场的进化阶段开放；不到究极体的路线也抽不到那时的牌。 */
export const openStage = (s: Session) =>
  Math.min(GAUNTLET[s.index + 1].tier, (s.route && ROUTES[s.route].cap) || 3);

/**
 * 抽取奖励：两张能力牌、一张通用牌。牌组里有牌能长成特殊牌时，其中一张能力牌就是它。
 * 成熟期会好几种能力，两张来自不同的能力，好让人各试一点；
 * 之后以主要能力为主，会另一种能力的，它的牌和通用牌混在一起抽。
 * 上一段带过来的能力不占前两张：它的特殊牌也只混在第三张里。
 * 已升级的牌不再出现；同一场连抽两次时，第二次不重复第一次给过的牌。
 */
function drawOffers(s: Session) {
  const rand = randomFrom(s.seed, 100 + s.index * 10 + s.picks);
  const { deck, offers: shown } = s;
  const draw = <T extends string>(from: T[], count: number) => {
    const left = from.filter((id) => !deck.includes(`${id}+`) && !shown.includes(id));
    const drawn: T[] = [];
    while (drawn.length < count && left.length)
      drawn.push(...left.splice(Math.floor(rand() * left.length), 1));
    return drawn;
  };
  const open = (ability: Ability) =>
    poolCards(ability).filter((id) => cardDef(id).stage! <= openStage(s) && fits(deck, id));
  /** 不必等别的牌长成，直接抽得到的。 */
  const direct = (ability: Ability) =>
    open(ability).filter((id) => !cardDef(id).base || deck.includes(id));
  const growing = (id: string) => gainOf(deck, id).kind === 'grow';

  const count = REWARD_CHOICES - 1;
  const offers: string[] = [];
  const spare = poolCards('common');
  const abilities = skillsOf(s);
  if (s.route && openStage(s) > 1) {
    const [main, ...also] = abilities;
    const own = abilitiesOf(s.partner, s.route);
    offers.push(...draw(own.flatMap(open).filter(growing), 1));
    offers.push(...draw(direct(main), count - offers.length));
    for (const ability of also)
      spare.push(
        ...open(ability).filter(
          (id) => direct(ability).includes(id) || (!own.includes(ability) && growing(id)),
        ),
      );
  } else for (const ability of draw(abilities, count)) offers.push(...draw(direct(ability), 1));
  return [...offers, ...draw(spare, REWARD_CHOICES - offers.length)];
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
  else afterLoot(s);
}

/** 打完这一场该选的路线，还不看条件。 */
export const choices = (s: Session) =>
  nextRoutes(s.partner, s.route).filter((id) => ROUTES[id].after <= s.index);
/** 先选进化路线再抽奖励，刚开放的牌马上就抽得到。 */
function afterLoot(s: Session) {
  if (choices(s).length) s.phase = 'route';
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
  afterLoot(s);
  return true;
}

function leaveReward(s: Session) {
  s.offers = [];
  // v0.9.0 的对局先抽奖励再选路线。
  if (choices(s).length) {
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

/** 拿一张奖励牌。新牌要用 replace 指定换掉哪一张；id 为 null 表示跳过。 */
export function takeReward(s: Session, id: string | null, replace?: string): boolean {
  if (s.phase !== 'reward') return false;
  if (id !== null) {
    if (!s.offers.includes(id)) return false;
    const gain = gainOf(s.deck, id);
    const slot = s.deck.indexOf(gain.from ?? replace ?? '');
    if (slot < 0) return false;
    s.deck[slot] = gain.id;
    sortDeck(s.deck);
  }
  s.picks--;
  if (s.picks > 0) s.offers = drawOffers(s);
  else leaveReward(s);
  return true;
}

/** 一条路线的进化条件做到了多少。now 为正在打的这一场，它结束前还没记进 records。 */
export function growth(records: BattleStats[], id: RouteId, now?: BattleStats) {
  const { goal } = ROUTES[id];
  if (!goal) return 0;
  const { stat, count } = goal;
  // 旧存档里没有这几项计数，按 0 算。
  const done = [...records, ...(now ? [now] : [])].reduce((n, stats) => n + (stats[stat] ?? 0), 0);
  return Math.min(count, done);
}
/** 能选的路线：没有条件的和条件做满的都可以；一条都没有时，开放最接近的。隐藏的只有做满才算。 */
export function openRoutes(s: Session): RouteId[] {
  const routes = choices(s);
  // v0.7.0 打到一半的对局没数过这些牌，不该因此少一条路。
  if (s.records.some((record) => record.burnCards === undefined)) return routes;
  const share = (id: RouteId) => {
    const { goal } = ROUTES[id];
    return goal ? growth(s.records, id) / goal.count : 1;
  };
  const best = Math.max(...routes.filter((id) => !ROUTES[id].secret).map(share));
  return routes.filter((id) => share(id) === (ROUTES[id].secret ? 1 : best));
}

/** 一条路线的条件现在做到了多少，正在打的这一场也算。 */
export const progress = (s: Session, id: RouteId) =>
  growth(s.records, id, s.phase === 'battle' ? s.battle!.stats : undefined);
/** 条件已经做满，或者本来就没有条件。 */
export const reached = (s: Session, id: RouteId) =>
  progress(s, id) >= (ROUTES[id].goal?.count ?? 0);
/** 两场之间看的是下一场的进化阶段。 */
const between = (s: Session) => ['loot', 'reward', 'route'].includes(s.phase);
const tierNow = (s: Session) => GAUNTLET[between(s) ? s.index + 1 : s.index].tier;
/** 这一局已经开放的形态：选路线之前的，和走过的路线到眼下这一阶段为止的。 */
export const unlockedForms = (s: Session) => [
  ...PARTNERS[s.partner].forms,
  ...s.path.flatMap((id) =>
    routeForms(id)
      .filter((form) => form.tier <= tierNow(s))
      .map((form) => form.id),
  ),
];
/** 进化图：现在能用的形态，和眼下这一场进化会变成的那个。 */
export function openForms(s: Session): { open: string[]; now: string | null } {
  // 该选了就是能选的那几条；还没到时，条件一做满就亮。
  const choosing = between(s) && choices(s).length > 0;
  const ahead = choosing
    ? openRoutes(s)
    : nextRoutes(s.partner, s.route).filter((id) => reached(s, id));
  return {
    open: [...unlockedForms(s), ...ahead.map((id) => ROUTES[id].forms[0])],
    now: choosing ? null : evolvedForm(s.partner, s.route, tierNow(s)),
  };
}

export function chooseRoute(s: Session, id: RouteId): boolean {
  if (s.phase !== 'route' || !openRoutes(s).includes(id)) return false;
  enterRoute(s, id);
  return true;
}
/** 后面的敌人里有走过的形态时换一组，免得自己打自己；没有别的可换就照旧，首领因此不变。 */
function avoidSelf(s: Session) {
  const mine = s.path.flatMap((id) => ROUTES[id].forms);
  const clash = (ids: string[]) => ids.some((id) => mine.includes(id));
  s.plan = s.plan.map((ids, i) =>
    i > s.index && clash(ids)
      ? (GAUNTLET[i].encounters.find((other) => !clash(other)) ?? ids)
      : ids,
  );
}

/** 走上一条路线：有核心牌的，换掉两张利爪；接着抽奖励。模拟脚本直接调用，不看进化条件。 */
export function enterRoute(s: Session, id: RouteId) {
  s.route = id;
  s.path = [...s.path, id];
  avoidSelf(s);
  for (const card of ROUTES[id].core ?? []) {
    // 利爪可能已经换掉了，此时顶替第一张起始牌。
    let slot = s.deck.findIndex((owned) => baseId(owned) === 'claw');
    if (slot < 0) slot = s.deck.findIndex((owned) => cardDef(owned).pool === 'starter');
    s.deck[Math.max(0, slot)] = card;
  }
  sortDeck(s.deck);
  openRewards(s);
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
