// 一局旅途的流程状态：在地图上选下一站、战斗、进化路线、抽牌奖励、事件、营地、结算。界面与模拟脚本共用。
// 牌组从 12 张起，新牌直接加进来，特殊牌由指定的牌长成，抽到已有的牌则升级它；营地和回收站能移除一张。
import { BADGE, BADGE_CHOICES, BADGE_IDS } from './badges';
import type { BadgeId } from './badges';
import { applyAction, BOND_CARRY, startBattle } from './battle';
import type { Trace } from './battle';
import {
  abilitiesOf,
  baseId,
  cardDef,
  cardsFor,
  ENEMIES,
  evolvedForm,
  growsInto,
  keptAt,
  lootOf,
  movable,
  PARTNERS,
  PLAYER_MAX_HP,
  nextRoutes,
  poolCards,
  routeForms,
  ROUTES,
  routesFrom,
  suits,
  upgradable,
} from './content';
import { eventOf, EVENTS, NEST } from './events';
import type { EventOption } from './events';
import {
  BOSS_HEAL,
  CAMP,
  chapterAt,
  CHAPTER_STOPS,
  CHAPTERS,
  drawMap,
  FORKS_AT,
  LAST_STOP,
  picksAt,
  scaled,
  tierAt,
} from './journey';
import type { Stop, StopKind } from './journey';
import type { Ability, Action, Battle, BattleStats, Effect, PartnerId, RouteId } from './types';

export const REWARD_CHOICES = 3;
/** 跟着走的同伴那张牌。 */
const GUEST = poolCards('friend')[0];

export interface BattleRecord extends BattleStats {
  /** 在第几站，那是哪一种。 */
  index: number;
  kind: StopKind;
  enemies: string[];
  won: boolean;
  hpBefore: number;
}

export type Phase =
  'map' | 'camp' | 'event' | 'battle' | 'badge' | 'reward' | 'route' | 'won' | 'lost';

export interface Session {
  seed: number;
  partner: PartnerId;
  /** 眼下走的这一段路线。 */
  route: RouteId | null;
  /** 走过的每一段路线，最后一段就是 route。 */
  path: RouteId[];
  /** 走到第几站，和它在那一排的哪一处。 */
  index: number;
  col: number;
  phase: Phase;
  deck: string[];
  /** 刚掉落、还没摆进奖励里的敌人牌。 */
  drops: string[];
  hp: number;
  maxHp: number;
  /** 带入下一场的羁绊。 */
  bond: number;
  /** 带着的徽章，和打赢精英、打开宝箱时摆出来的两枚。 */
  badges: BadgeId[];
  medals: BadgeId[];
  /** 希望徽章还没用过。 */
  hope: boolean;
  /** 整张地图，开局时按种子一次画完。 */
  map: Stop[][];
  /** 当前可选的奖励牌。 */
  offers: string[];
  /** 这里还能抽几次奖励，包括当前这次；total 是一共几次。 */
  picks: number;
  total: number;
  /** 这次奖励里没要的长成牌，和上次没要、这次先不摆出来的。 */
  passed: string[];
  resting: string[];
  /** 正在遇到的事件；said 为选了哪一项，正等着看结果。gift 是对方拿出来换的牌。 */
  event: { id: string; said: number | null; gift?: string } | null;
  /** 遇到过的事件，同一局不重复。 */
  met: string[];
  /** 帮过几次库拉蒙，喂给它的是哪张牌。 */
  helped: number;
  fed: string | null;
  /** 还有下文的事：再打赢几场就会遇到；rounds 是要在几回合之内打赢。 */
  ahead: { id: string; wins: number; rounds?: number }[];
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

/** v0.15 及以前每章五站，地图一共十五排。 */
export const OLD_STOPS = 15;
/** 把旧地图上没走完的一局搬到现在的地图上：站着的那一处原样放进差不多的位置，前面换成新的路。 */
export function stretch(s: Session): Session {
  const moved = (index: number) =>
    Math.floor(index / 5) * CHAPTER_STOPS + [0, 1, 4, 5, 6][index % 5];
  const map = drawMap(randomFrom(s.seed, 1));
  const index = moved(s.index);
  const { kind, foes, nest } = s.map[s.index][s.col];
  const col = Math.max(
    0,
    map[index].findIndex((stop) => stop.kind === kind),
  );
  map[index][col] = { ...map[index][col], kind, foes, nest };
  const next = {
    ...s,
    map,
    index,
    col,
    records: s.records.map((record) => ({ ...record, index: moved(record.index) })),
  };
  avoidSelf(next);
  return next;
}

/** 眼下这一站。 */
export const stopOf = (s: Session) => s.map[s.index][s.col];
/** 在这一章里救人，要几回合之内打赢。 */
export const rushRounds = (s: Session) => CHAPTERS[chapterAt(s.index)].chase.rounds;
/** 这一场要在几回合之内打赢，才救得下来；没有限制时为空。 */
export const deadline = (s: Session) => s.ahead.find(({ rounds }) => rounds)?.rounds;
/** 正赶着救谁：是谁，还有要在几回合之内打赢；平常为空。 */
export const rescueOf = (s: Session) => {
  const rounds = deadline(s);
  return rounds ? { id: eventOf(s.met[s.met.length - 1]).figure, rounds } : null;
};
/** 眼下这一站打起来算哪一种：事件里的是精英，限了回合的照平常算。 */
const fightKind = (s: Session) =>
  stopOf(s).kind !== 'event' ? stopOf(s).kind : deadline(s) ? 'fight' : 'elite';

function beginBattle(s: Session) {
  const kind = fightKind(s);
  const scale = CHAPTERS[chapterAt(s.index)].scale[kind as 'fight' | 'elite' | 'boss'];
  s.phase = 'battle';
  s.battle = startBattle({
    seed: (Math.imul(s.seed, 2654435761) + Math.imul(s.index + 1, 40503)) >>> 0,
    deck: s.deck,
    enemies: stopOf(s).foes.map((id) => scaled(ENEMIES[id], scale)),
    hp: s.hp,
    maxHp: s.maxHp,
    partner: s.partner,
    route: s.route,
    tier: tierAt(s.index),
    bond: s.bond,
    badges: s.badges,
    hope: s.hope,
  });
}

/** 从这里走得到下一排的哪几处。 */
export const waysOn = (s: Session) => (s.phase === 'map' ? stopOf(s).links : []);
/** 上路，去下一排的某一处。 */
export function travel(s: Session, col: number): boolean {
  if (!waysOn(s).includes(col)) return false;
  s.index++;
  s.col = col;
  s.battle = null;
  const { kind } = stopOf(s);
  if (kind === 'camp') s.phase = 'camp';
  else if (kind === 'event') meetEvent(s);
  else if (kind === 'chest') openMedals(s);
  else beginBattle(s);
  return true;
}

export function newSession(seed: number, partner: PartnerId): Session {
  const s: Session = {
    seed,
    partner,
    route: null,
    path: [],
    index: 0,
    col: 0,
    phase: 'battle',
    deck: [...PARTNERS[partner].deck],
    drops: [],
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    bond: 0,
    badges: [],
    medals: [],
    hope: true,
    map: drawMap(randomFrom(seed, 1)),
    offers: [],
    picks: 0,
    total: 0,
    passed: [],
    resting: [],
    event: null,
    met: [],
    helped: 0,
    fed: null,
    ahead: [],
    battle: null,
    records: [],
  };
  beginBattle(s);
  return s;
}

/** 拿到一张奖励牌会怎样：升级已有的、由另一张长成，或者新加入一张。 */
export interface Gain {
  kind: 'upgrade' | 'grow' | 'new';
  /** 实际进牌组的那张。 */
  id: string;
  /** 被它换掉的牌；新牌直接加进牌组，没有。 */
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

/** 某个阶段会的能力：上一段会的，有些能带到这一段来。 */
export function skillsOf(
  { partner, route, path }: Pick<Session, 'partner' | 'route' | 'path'>,
  stage: number,
) {
  const before = path.slice(0, -1).flatMap((id) => ROUTES[id].abilities);
  const kept = keptAt(route, stage).filter((id) => before.includes(id));
  return [...abilitiesOf(partner, route), ...kept];
}

/** 牌组里的这张牌还能长成哪些特殊牌：能力对得上，而且还没长出来。还要再选路线时，选得到的都算。 */
export function sproutsOf(s: Session, id: string) {
  const ahead = routesFrom(nextRoutes(s.partner, s.route)).filter((id) => !ROUTES[id].secret);
  const pools: string[] = ahead.length
    ? ahead.flatMap((route) => ROUTES[route].abilities)
    : skillsOf(s, openStage(s));
  return growsInto(id).filter(
    (special) =>
      pools.includes(cardDef(special).pool) &&
      suits(s.partner, special) &&
      !s.deck.some((owned) => baseId(owned) === special),
  );
}

/** 要靠别的牌先给出灼烧、符印、推迟或付出生命才有用的效果。 */
const LEANS: [effect: keyof Effect, on: 'burn' | 'seal' | 'delay' | 'cost'][] = [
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
  ['sealHunt', 'delay'],
  ['chase', 'delay'],
  ['delayShield', 'delay'],
  ['bloodDamage', 'cost'],
  ['bloodShield', 'cost'],
];
/** 牌组里有没有东西配得上这张牌：引爆要先有灼烧，解印要先有符印。 */
const fits = (deck: string[], id: string) =>
  LEANS.every(
    ([effect, on]) =>
      !cardDef(id)[effect] || [id, ...deck].some((card) => (cardDef(card)[on] ?? 0) > 0),
  );

/** 奖励按下一站的进化阶段开放；不到究极体的路线也抽不到那时的牌。 */
export const openStage = (s: Session) =>
  Math.min(tierAt(s.index + 1), (s.route && ROUTES[s.route].cap) || 3);

/** 从里面不重复地抽几张。 */
function deal<T>(from: T[], count: number, rand: () => number) {
  const left = [...from];
  const drawn: T[] = [];
  while (drawn.length < count && left.length)
    drawn.push(...left.splice(Math.floor(rand() * left.length), 1));
  return drawn;
}
/** 这种能力里已经开放、牌组也配得上的牌。 */
const openCards = (s: Session, ability: Ability) =>
  poolCards(ability).filter(
    (id) => cardDef(id).stage! <= openStage(s) && suits(s.partner, id) && fits(s.deck, id),
  );
/** 其中不必等别的牌长成，直接抽得到的。 */
const directCards = (s: Session, ability: Ability) =>
  openCards(s, ability).filter((id) => !cardDef(id).base || s.deck.includes(id));

/**
 * 抽取奖励：两张能力牌、一张通用牌。牌组里有牌能长成特殊牌时，其中一张能力牌就是它。
 * 成熟期会好几种能力，两张来自不同的能力，好让人各试一点；
 * 之后以主要能力为主，会另一种能力的，它的牌和通用牌混在一起抽。
 * 上一段带过来的能力不占前两张：它的特殊牌也只混在第三张里。
 * 这一场掉了敌人牌时，它占第三张；一次只摆一张，还能再抽就留到下一次。
 * 没要的长成牌歇一次奖励再来，免得每次都占一格。
 * 已升级的牌不再出现；同一场连抽两次时，第二次不重复第一次给过的牌。
 */
function drawOffers(s: Session) {
  const rand = randomFrom(s.seed, 100 + s.index * 10 + s.picks);
  const { deck, offers: shown } = s;
  const growing = (id: string) => gainOf(deck, id).kind === 'grow';
  const tired = (id: string) => s.passed.includes(id) || s.resting.includes(id);
  const draw = <T extends string>(from: T[], count: number) =>
    deal(
      from.filter(
        (id) => !deck.includes(`${id}+`) && !shown.includes(id) && !(tired(id) && growing(id)),
      ),
      count,
      rand,
    );
  const open = (ability: Ability) => openCards(s, ability);
  const direct = (ability: Ability) => directCards(s, ability);

  const count = REWARD_CHOICES - 1;
  const offers: string[] = [];
  const spare = poolCards('common');
  const abilities = skillsOf(s, openStage(s));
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
  const prize = s.drops.slice(0, 1);
  s.drops = s.drops.slice(1);
  return [...offers, ...draw(spare, REWARD_CHOICES - offers.length - prize.length), ...prize];
}

/** 回合数超过该值视为僵持并判负，只用于脚本模拟。 */
export const ROUND_CAP = 30;

function closeBattle(s: Session, won: boolean) {
  const battle = s.battle!;
  s.records.push({
    ...battle.stats,
    index: s.index,
    kind: fightKind(s),
    enemies: stopOf(s).foes,
    won,
    hpBefore: s.hp,
  });
  // 下文近了一步；限了回合又没赶上的，就没有下文。
  s.ahead = s.ahead
    .filter(({ rounds }) => !rounds || battle.stats.rounds <= rounds)
    .map(({ id, wins }) => ({ id, wins: wins - 1 }));
  s.hp = battle.hp;
  if (!won) {
    s.phase = 'lost';
    return;
  }
  s.bond = Math.min(BOND_CARRY, battle.bond);
  if (s.badges.includes('hope')) s.hope = battle.hope;
  if (s.index === LAST_STOP) {
    s.phase = 'won';
    return;
  }
  if (s.badges.includes('love')) s.hp = Math.min(s.maxHp, s.hp + BADGE.love);
  // 最后击败的排在前面；已经升级过的不再给。
  s.drops = [...new Set([...battle.drops].reverse().map((enemy) => lootOf(enemy)!))].filter(
    (id) => !s.deck.includes(`${id}+`),
  );
  // 先选进化路线再抽奖励，刚开放的牌马上就抽得到。
  if (choices(s).length) s.phase = 'route';
  else if (stopOf(s).kind === 'elite') openMedals(s);
  else openRewards(s, spoils(s));
}

/** 打完这一场该选的路线，还不看条件。 */
export const choices = (s: Session) =>
  nextRoutes(s.partner, s.route).filter((id) => FORKS_AT[ROUTES[id].after] <= s.index);
/** 打赢精英或打开宝箱：还没有的徽章里摆出两枚，选一枚；精英之后还要抽牌。 */
function openMedals(s: Session) {
  s.phase = 'badge';
  s.medals = deal(
    BADGE_IDS.filter((id) => !s.badges.includes(id)),
    BADGE_CHOICES,
    randomFrom(s.seed, 800 + s.index),
  );
}
export function takeBadge(s: Session, id: BadgeId): boolean {
  if (s.phase !== 'badge' || !s.medals.includes(id)) return false;
  s.badges = [...s.badges, id];
  s.medals = [];
  if (stopOf(s).kind === 'chest') backToMap(s);
  else openRewards(s, spoils(s));
  return true;
}
/** 刚打赢的这一场抽几次奖励；事件里的精英不给徽章，多抽两次。 */
const spoils = (s: Session) => {
  const { kind } = s.records[s.records.length - 1];
  return picksAt(s.index, kind) + (stopOf(s).kind === 'event' && kind === 'elite' ? 2 : 0);
};

function openRewards(s: Session, count: number) {
  s.phase = 'reward';
  s.picks = s.total = count;
  s.resting = s.passed;
  s.passed = [];
  s.offers = drawOffers(s);
}

/** 打败一章的首领后，上路前会回复多少生命。 */
export const restHeal = (s: Session) =>
  s.index < LAST_STOP && stopOf(s).kind === 'boss'
    ? Math.min(s.maxHp - s.hp, Math.ceil(s.maxHp * BOSS_HEAL))
    : 0;
/** 这一站的事都做完了，回到地图上。 */
function backToMap(s: Session) {
  s.hp += restHeal(s);
  s.offers = [];
  s.drops = [];
  goOn(s);
}
/** 上路之前，先见见赶来道谢的。 */
function goOn(s: Session) {
  s.event = null;
  const next = s.ahead.findIndex(({ wins }) => wins <= 0);
  if (next < 0) s.phase = 'map';
  else meetAgain(s, s.ahead.splice(next, 1)[0].id);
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

/** 拿一张奖励牌：换掉该换的那张，新牌直接加进来。id 为 null 表示跳过。 */
export function takeReward(s: Session, id: string | null): boolean {
  if (s.phase !== 'reward' || (id !== null && !s.offers.includes(id))) return false;
  s.passed.push(
    ...s.offers.filter((other) => other !== id && gainOf(s.deck, other).kind === 'grow'),
  );
  if (id !== null) {
    const gain = gainOf(s.deck, id);
    if (gain.from) s.deck[s.deck.indexOf(gain.from)] = gain.id;
    else s.deck.push(gain.id);
    sortDeck(s.deck);
  }
  s.picks--;
  if (s.picks > 0) s.offers = drawOffers(s);
  else backToMap(s);
  return true;
}

/** 一条路线的进化条件做到了多少。now 为正在打的这一场，它结束前还没记进 records。 */
export function growth(records: BattleStats[], id: RouteId, now?: BattleStats) {
  const { goal } = ROUTES[id];
  if (!goal) return 0;
  const { stat, count } = goal;
  const done = [...records, ...(now ? [now] : [])].reduce((n, stats) => n + stats[stat], 0);
  return Math.min(count, done);
}
/** 能选的路线：没有条件的和条件做满的都可以；一条都没有时，开放最接近的。隐藏的只有做满才算。 */
export function openRoutes(s: Session): RouteId[] {
  const routes = choices(s);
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
/** 一站的事做完以后，看的是下一站的进化阶段。 */
const between = (s: Session) => ['badge', 'reward', 'route', 'map'].includes(s.phase);
const tierNow = (s: Session) => tierAt(between(s) ? s.index + 1 : s.index);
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
  s.map = s.map.map((row, i) => {
    if (i <= s.index) return row;
    const { opening, fights, elites, bosses } = CHAPTERS[chapterAt(i)];
    return row.map((stop) => {
      if (!clash(stop.foes)) return stop;
      const same = (ids: string[]) => ids.join() === stop.foes.join();
      const group = [opening, fights, elites, bosses].find((list) => list.some(same));
      return { ...stop, foes: group?.find((ids) => !clash(ids)) ?? stop.foes };
    });
  });
}

/** 走上一条路线：有核心牌的，换掉两张利爪；要换起始牌的也在这时换。接着抽奖励。模拟脚本直接调用，不看进化条件。 */
export function enterRoute(s: Session, id: RouteId) {
  s.route = id;
  s.path = [...s.path, id];
  avoidSelf(s);
  const reach = cardsFor(s.partner, id, 3);
  const sprouts = growsInto('claw').some((special) => reach.includes(special));
  for (const card of ROUTES[id].core ?? []) {
    // 利爪可能已经升级、长成别的或移除了：没有就直接加进来；这条路上还能长的，留下最后一张。
    const claws = s.deck.filter((owned) => baseId(owned) === 'claw');
    if (claws.length > (sprouts ? 1 : 0)) s.deck[s.deck.indexOf(claws[0])] = card;
    else s.deck.push(card);
  }
  const { swap } = ROUTES[id];
  if (swap) {
    // 升级过的换来的也是升级过的；已经移除了就直接加进来。
    const slot = s.deck.findIndex((owned) => baseId(owned) === swap.from);
    if (slot < 0) s.deck.push(swap.to);
    else s.deck[slot] = s.deck[slot].replace(swap.from, swap.to);
  }
  sortDeck(s.deck);
  openRewards(s, spoils(s));
}

/** 升级牌组里的一张；升级过的不行。 */
function train(s: Session, id: string): boolean {
  const slot = s.deck.indexOf(id);
  if (slot < 0 || !upgradable(id)) return false;
  s.deck[slot] = `${id}+`;
  sortDeck(s.deck);
  return true;
}

/** 从牌组里拿掉一张。 */
function remove(s: Session, id: string): boolean {
  const slot = s.deck.indexOf(id);
  if (slot < 0 || !movable(id)) return false;
  s.deck.splice(slot, 1);
  return true;
}

/** 营地里某个选择实际能回复的生命，不超过上限。 */
export const campHeal = (s: Session, choice: keyof typeof CAMP) =>
  Math.min(s.maxHp - s.hp, Math.ceil(s.maxHp * CAMP[choice]));
/** 营地三选一：休息多回复一些生命；特训和移除少回复一些，另外升级或拿掉一张牌。 */
export function campRest(s: Session): boolean {
  if (s.phase !== 'camp') return false;
  s.hp += campHeal(s, 'rest');
  backToMap(s);
  return true;
}
export function campTrain(s: Session, id: string): boolean {
  if (s.phase !== 'camp' || !train(s, id)) return false;
  s.hp += campHeal(s, 'train');
  backToMap(s);
  return true;
}
export function campRemove(s: Session, id: string): boolean {
  if (s.phase !== 'camp' || !remove(s, id)) return false;
  s.hp += campHeal(s, 'remove');
  backToMap(s);
  return true;
}

/** 拿来送人的牌：主要能力里还没有的一张，已经升级过。 */
function giftFrom(s: Session, rand: () => number) {
  const [gift] = deal(
    directCards(s, abilitiesOf(s.partner, s.route)[0]).filter(
      (id) => !s.deck.some((owned) => baseId(owned) === id),
    ),
    1,
    rand,
  );
  return gift && `${gift}+`;
}
/** 帮过的数码兽带着东西回来。 */
function meetAgain(s: Session, id: string) {
  const any = giftFrom(s, randomFrom(s.seed, 700 + s.index)) ?? 'step+';
  s.phase = 'event';
  // 到家了，就不再占牌组里的一张。
  if (id === 'home') s.deck = s.deck.filter(movable);
  const gift = { saved: `${lootOf('hagurumon')}+`, hatch: s.fed && `${baseId(s.fed)}+` }[id];
  s.event = { id, said: null, gift: gift || any };
}

/** 从这件事里会得到的，固定是哪张牌；大多数没有。 */
export const giftOf = (id: string): string | undefined => ({ lost: GUEST })[id];
/** 走进一处事件：该遇上库拉蒙、而且之前每次都帮了它，就是它；否则从没遇到过的里面抽。 */
function meetEvent(s: Session) {
  const rand = randomFrom(s.seed, 500 + s.index);
  const chapter = chapterAt(s.index);
  const gift = giftFrom(s, rand);
  const fresh = EVENTS.filter(
    ({ id, until = chapter }) =>
      !s.met.includes(id) && chapter <= until && (id !== 'trader' || gift),
  );
  // 都遇到过了就再来一眼泉水。
  const [next] = deal(fresh.length ? fresh : [eventOf('spring')], 1, rand);
  // 每条道都有一处；这一章已经遇到过的，不再遇一次。
  const nest = NEST[chapter];
  const { id } = stopOf(s).nest && s.helped === chapter && !s.met.includes(nest.id) ? nest : next;
  s.phase = 'event';
  s.met = [...s.met, id];
  s.event = { id, said: null };
  const offered = id === 'trader' ? gift : giftOf(id);
  if (offered) s.event.gift = offered;
  if (eventOf(id).chased) {
    const [chaser] = deal(CHAPTERS[chapter].chase.foes, 1, randomFrom(s.seed, 600 + s.index));
    stopOf(s).foes = [chaser];
  }
}
/** 这个选择实际会让生命增减多少；会倒下的不能选。 */
export const eventHeal = (s: Session, { hp = 0 }: EventOption) => Math.min(s.maxHp - s.hp, hp);
export const canChoose = (s: Session, { hp = 0, pick }: EventOption) =>
  s.hp + hp > 0 && (pick !== 'train' || s.deck.some(upgradable));
/** 在事件里选一项；要挑牌的用 card 指定是哪一张。 */
export function chooseEvent(s: Session, index: number, card = ''): boolean {
  if (s.phase !== 'event' || !s.event || s.event.said !== null) return false;
  const option = eventOf(s.event.id).options[index];
  if (!option || !canChoose(s, option)) return false;
  if (option.pick === 'train' && !train(s, card)) return false;
  if (['remove', 'feed'].includes(option.pick!) && !remove(s, card)) return false;
  if (option.pick === 'feed') s.fed = card;
  if (option.pick === 'trade') {
    const slot = s.deck.indexOf(card);
    if (slot < 0 || !movable(card)) return false;
    s.deck[slot] = s.event.gift!;
    sortDeck(s.deck);
  }
  if (option.join) {
    s.deck.push(s.event.gift!);
    sortDeck(s.deck);
  }
  if (option.later)
    s.ahead.push({ ...option.later, ...(option.rush && { rounds: rushRounds(s) }) });
  s.hp += eventHeal(s, option);
  s.maxHp += option.maxHp ?? 0;
  if (option.help) s.helped++;
  if (option.fight) {
    s.event = null;
    beginBattle(s);
  } else if (option.says) s.event = { ...s.event, said: index };
  else if (option.picks) openRewards(s, option.picks);
  else goOn(s);
  return true;
}
/** 看完选择的结果，继续上路。 */
export function leaveEvent(s: Session): boolean {
  if (s.phase !== 'event' || !s.event || s.event.said === null) return false;
  goOn(s);
  return true;
}
