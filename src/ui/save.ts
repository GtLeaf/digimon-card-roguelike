// 本地存档：进行中的一局、上次选的搭档、历史战绩与见过的牌。
// 旧版（v0.3 及以前）的存档键是 digimon-journey-v1，规则完全不同，这里不读取也不删除。
import { BADGES } from '../game/badges';
import { baseId, CARDS, ENEMIES, FORM_NAMES, PARTNERS, poolCards, ROUTES } from '../game/content';
import { isEvent } from '../game/events';
import { LAST_STOP } from '../game/journey';
import { giftOf, OLD_STOPS, stopOf, stretch, unlockedForms } from '../game/session';
import type { Session } from '../game/session';
import type { BattleStats, Enemy, EnemyActionDef, PartnerId, RouteId } from '../game/types';

const SAVE_KEY = 'digimon-journey-v2';
/** 存档结构或卡牌、敌人编号变动时递增；旧结构的进行中对局会被放弃，战绩保留。 */
const SAVE_VERSION = 4;

export interface SaveData {
  session: Session | null;
  /** 标题页选中的搭档。 */
  partner: PartnerId;
  /** 开局次数。 */
  runs: number;
  /** 通关次数。 */
  wins: number;
  /** 见过的牌，图鉴里能翻看；起始牌一开始就算见过。 */
  seen: string[];
  /** 开放过的形态，进化图上亮着；隐藏路线的在里面才画出来。 */
  found: string[];
  /** 见过的首领，地图上不再只是影子。 */
  bosses: string[];
}

/** 这一局开放的形态也记下来。 */
export const find = (found: string[], s: Session) => [...new Set([...found, ...unlockedForms(s)])];
/** 走到首领面前，就算见过它。 */
export const face = (bosses: string[], s: Session) =>
  stopOf(s).kind === 'boss' ? [...new Set([...bosses, ...stopOf(s).foes])] : bosses;
/** 进过牌组、奖励里给过、敌人掉过、别人拿出来换的，都算见过。 */
export const meet = (seen: string[], s: Session) => [
  ...new Set([
    ...seen,
    ...[...s.deck, ...s.offers, ...s.drops, s.event?.gift]
      .filter((id) => !!id)
      .map((id) => baseId(id!)),
  ]),
];

const count = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
const validPartner = (value: unknown): value is PartnerId =>
  typeof value === 'string' && Object.hasOwn(PARTNERS, value);

const validCard = (id: unknown) => typeof id === 'string' && Object.hasOwn(CARDS, baseId(id));

const validForm = (id: unknown) => typeof id === 'string' && Object.hasOwn(FORM_NAMES, id);

const validRoute = (value: unknown): value is RouteId =>
  typeof value === 'string' && Object.hasOwn(ROUTES, value);

function validSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false;
  const s = value as Partial<Session>;
  return (
    typeof s.phase === 'string' &&
    validPartner(s.partner) &&
    [s.route, ...(s.path ?? [])].every((id) => id == null || validRoute(id)) &&
    Number.isInteger(s.index) &&
    s.index! >= 0 &&
    Array.isArray(s.deck) &&
    s.deck.every(validCard) &&
    Array.isArray(s.drops) &&
    s.drops.every(validCard) &&
    Array.isArray(s.map) &&
    [LAST_STOP + 1, OLD_STOPS].includes(s.map.length) &&
    s.index! < s.map.length &&
    s.map.flat().every(({ foes }) => foes.every((id) => Object.hasOwn(ENEMIES, id))) &&
    !!s.map[s.index!][s.col!] &&
    (s.phase !== 'event' || isEvent(s.event?.id)) &&
    (s.ahead ?? []).every(({ id }) => isEvent(id)) &&
    [...(s.badges ?? []), ...(s.medals ?? [])].every((id) => Object.hasOwn(BADGES, id)) &&
    Array.isArray(s.offers) &&
    Array.isArray(s.records) &&
    (s.phase !== 'battle' || (typeof s.battle === 'object' && s.battle !== null))
  );
}

/** 敌人和招式的名字跟着对局存下来了：读档时照现在的语言重新写上，改过译名也一样。 */
function rename(e: Enemy): Enemy {
  const { name, trait, pattern } = ENEMIES[e.def.id];
  const names = new Map(
    e.def.pattern.flatMap((turn, i) =>
      turn.map((a, k) => [a.name, pattern[i]?.[k]?.name ?? a.name] as const),
    ),
  );
  const relabel = <T extends EnemyActionDef>(a: T): T => ({
    ...a,
    name: names.get(a.name) ?? a.name,
  });
  return {
    ...e,
    def: { ...e.def, name, trait, pattern: e.def.pattern.map((turn) => turn.map(relabel)) },
    actions: e.actions.map(relabel),
  };
}

/** 旧对局里还没有的几项补上，旧地图换成新的，正在玩的一局更新后照样能接着打。 */
function complete(saved: Session): Session {
  const s = saved.map.length === OLD_STOPS ? stretch(saved) : saved;
  const fill = <T extends BattleStats>(stats: T): T => ({
    ...stats,
    bloodCards: stats.bloodCards ?? 0,
  });
  const { battle, event } = s;
  return {
    ...s,
    fed: s.fed ?? null,
    ahead: s.ahead ?? [],
    badges: s.badges ?? [],
    medals: s.medals ?? [],
    passed: s.passed ?? [],
    resting: s.resting ?? [],
    hope: s.hope ?? true,
    event: event && { ...event, gift: event.gift ?? giftOf(event.id) },
    records: s.records.map(fill),
    battle: battle && {
      ...battle,
      paid: battle.paid ?? 0,
      twinned: battle.twinned ?? false,
      badges: battle.badges ?? [],
      hope: battle.hope ?? false,
      struck: battle.struck ?? false,
      locked: battle.locked ?? null,
      ice: battle.ice ?? null,
      stats: fill(battle.stats),
      enemies: battle.enemies.map(rename),
    },
  };
}

export function loadSave(): SaveData {
  const empty: SaveData = {
    session: null,
    partner: 'guilmon',
    runs: 0,
    wins: 0,
    seen: poolCards('starter'),
    found: [],
    bosses: [],
  };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return empty;
    const data = JSON.parse(raw) as Partial<SaveData> & { version?: number };
    const session =
      data.version === SAVE_VERSION && validSession(data.session) ? complete(data.session) : null;
    const known = Array.isArray(data.seen) ? data.seen.filter(validCard) : [];
    const seen = [...new Set([...empty.seen, ...known])];
    const found = Array.isArray(data.found) ? data.found.filter(validForm) : [];
    const bosses = Array.isArray(data.bosses)
      ? data.bosses.filter((id) => typeof id === 'string' && Object.hasOwn(ENEMIES, id))
      : [];
    return {
      session,
      partner: validPartner(data.partner) ? data.partner : empty.partner,
      runs: count(data.runs),
      wins: count(data.wins),
      seen: session ? meet(seen, session) : seen,
      found: session ? find(found, session) : found,
      bosses,
    };
  } catch {
    return empty;
  }
}

/** 写入失败（隐私模式、空间不足）时返回 false，由界面提示玩家。 */
export function storeSave(save: SaveData): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, ...save }));
    return true;
  } catch {
    return false;
  }
}
