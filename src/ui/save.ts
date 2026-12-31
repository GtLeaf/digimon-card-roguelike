// 本地存档：进行中的一局、上次选的搭档、历史战绩与见过的牌。
// 旧版（v0.3 及以前）的存档键是 digimon-journey-v1，规则完全不同，这里不读取也不删除。
import { baseId, CARDS, FORM_NAMES, PARTNERS, poolCards, ROUTES } from '../game/content';
import { unlockedForms } from '../game/session';
import type { Session } from '../game/session';
import type { PartnerId, RouteId } from '../game/types';

const SAVE_KEY = 'digimon-journey-v2';
/** 存档结构或卡牌、敌人编号变动时递增；旧结构的进行中对局会被放弃，战绩保留。 */
const SAVE_VERSION = 2;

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
}

/** 这一局开放的形态也记下来。 */
export const find = (found: string[], s: Session) => [...new Set([...found, ...unlockedForms(s)])];
/** 进过牌组、奖励里给过、敌人掉过的，都算见过。 */
export const meet = (seen: string[], s: Session) => [
  ...new Set([...seen, ...[...s.deck, ...s.offers, ...s.drops, s.loot ?? s.deck[0]].map(baseId)]),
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
    Array.isArray(s.deck) &&
    s.deck.every(validCard) &&
    [s.loot, ...(s.drops ?? [])].every((id) => id == null || validCard(id)) &&
    Array.isArray(s.plan) &&
    Array.isArray(s.offers) &&
    Array.isArray(s.records) &&
    (s.phase !== 'battle' || (typeof s.battle === 'object' && s.battle !== null))
  );
}

/**
 * 旧版本的对局少几项，补上空的接着打：v0.7.0 没有敌人牌和进化条件的计数，v0.10.0 没有噬能和走过的路线。
 * 打完的几场没数过，保持原样。
 */
function complete(s: Session): Session {
  return {
    ...s,
    loot: s.loot ?? null,
    drops: s.drops ?? [],
    path: s.path ?? (s.route ? [s.route] : []),
    battle: s.battle && {
      ...s.battle,
      dodge: s.battle.dodge ?? 0,
      charge: s.battle.charge ?? 0,
      drops: s.battle.drops ?? [],
      stats: {
        ...{ burnCards: 0, sealCards: 0, delayCards: 0, spent: 0, rushBond: 0 },
        ...s.battle.stats,
      },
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
  };
  try {
    // v0.9.0 妖狐兽的起始攻击牌「狐叶楔」并进了利爪。
    const raw = localStorage.getItem(SAVE_KEY)?.replace(/"leaf(\+?)"/g, '"claw$1"');
    if (!raw) return empty;
    const data = JSON.parse(raw) as Partial<SaveData> & { version?: number };
    const session =
      data.version === SAVE_VERSION && validSession(data.session) ? complete(data.session) : null;
    const known = Array.isArray(data.seen) ? data.seen.filter(validCard) : [];
    const seen = [...new Set([...empty.seen, ...known])];
    const found = Array.isArray(data.found) ? data.found.filter(validForm) : [];
    return {
      session,
      partner: validPartner(data.partner) ? data.partner : empty.partner,
      runs: count(data.runs),
      wins: count(data.wins),
      seen: session ? meet(seen, session) : seen,
      found: session ? find(found, session) : found,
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
