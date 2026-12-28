// 本地存档：进行中的一局、上次选的搭档与历史战绩。
// 旧版（v0.3 及以前）的存档键是 digimon-journey-v1，规则完全不同，这里不读取也不删除。
import { baseId, CARDS, PARTNERS } from '../game/content';
import type { Session } from '../game/session';
import type { PartnerId } from '../game/types';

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
}

const count = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
const validPartner = (value: unknown): value is PartnerId =>
  typeof value === 'string' && Object.hasOwn(PARTNERS, value);

const validCard = (id: unknown) => typeof id === 'string' && Object.hasOwn(CARDS, baseId(id));

function validSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false;
  const s = value as Partial<Session>;
  return (
    typeof s.phase === 'string' &&
    validPartner(s.partner) &&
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

/** v0.7.0 及以前的对局没有敌人牌和进化条件的计数：补上空的，接着打。打完的几场没数过，保持原样。 */
function complete(s: Session): Session {
  return {
    ...s,
    loot: s.loot ?? null,
    drops: s.drops ?? [],
    battle: s.battle && {
      ...s.battle,
      dodge: s.battle.dodge ?? 0,
      drops: s.battle.drops ?? [],
      stats: { ...{ burnCards: 0, sealCards: 0, delayCards: 0 }, ...s.battle.stats },
    },
  };
}

export function loadSave(): SaveData {
  const empty: SaveData = { session: null, partner: 'guilmon', runs: 0, wins: 0 };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return empty;
    const data = JSON.parse(raw) as Partial<SaveData> & { version?: number };
    return {
      session:
        data.version === SAVE_VERSION && validSession(data.session) ? complete(data.session) : null,
      partner: validPartner(data.partner) ? data.partner : empty.partner,
      runs: count(data.runs),
      wins: count(data.wins),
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
