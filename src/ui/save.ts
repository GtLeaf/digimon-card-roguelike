// 本地存档：进行中的一局、历史战绩、是否看过玩法说明。
// 旧版（v0.3 及以前）的存档键是 digimon-journey-v1，规则完全不同，这里不读取也不删除。
import type { Session } from '../game/session';

const SAVE_KEY = 'digimon-journey-v2';
/** 存档结构或卡牌、敌人编号变动时递增；旧结构的进行中对局会被放弃，战绩保留。 */
const SAVE_VERSION = 1;

export interface SaveData {
  session: Session | null;
  /** 开局次数。 */
  runs: number;
  /** 通关次数。 */
  wins: number;
  helpSeen: boolean;
}

const count = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;

function validSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false;
  const s = value as Partial<Session>;
  return (
    typeof s.phase === 'string' &&
    Number.isInteger(s.index) &&
    Array.isArray(s.deck) &&
    Array.isArray(s.plan) &&
    Array.isArray(s.records) &&
    (s.phase !== 'battle' || (typeof s.battle === 'object' && s.battle !== null))
  );
}

export function loadSave(): SaveData {
  const empty: SaveData = { session: null, runs: 0, wins: 0, helpSeen: false };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return empty;
    const data = JSON.parse(raw) as Partial<SaveData> & { version?: number };
    return {
      session: data.version === SAVE_VERSION && validSession(data.session) ? data.session : null,
      runs: count(data.runs),
      wins: count(data.wins),
      helpSeen: data.helpSeen === true,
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
