// 一局旅途的流程状态：战斗、战后奖励、营地、结算。界面与模拟脚本共用。
// 阵容与奖励候选在开局时按种子一次抽完，与战斗内的选择无关。
import { applyAction, BOND_CARRY, startBattle } from './battle';
import { GAUNTLET, PLAYER_MAX_HP, REWARD_POOL, STARTER_DECK } from './content';
import type { Action, Battle } from './types';

export const MAX_COPIES = 2;
export const REWARD_CHOICES = 3;

export interface BattleRecord {
  label: string;
  enemies: string[];
  won: boolean;
  hpBefore: number;
  hpLost: number;
  rounds: number;
  precise: number;
  breaks: number;
  cancelled: number;
  evolutions: number;
  degenerations: number;
}

export type Phase = 'camp' | 'battle' | 'reward' | 'won' | 'lost';

export interface Session {
  seed: number;
  /** 当前所在的关卡下标。 */
  index: number;
  phase: Phase;
  deck: string[];
  hp: number;
  maxHp: number;
  /** 带入下一场的羁绊。 */
  bond: number;
  plan: { enemies: string[]; offers: string[] }[];
  battle: Battle | null;
  records: BattleRecord[];
}

function enterStage(s: Session) {
  const stage = GAUNTLET[s.index];
  if (stage.restBefore) {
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
    enemies: s.plan[s.index].enemies,
    hp: s.hp,
    maxHp: s.maxHp,
    bond: s.bond,
    maxStage: GAUNTLET[s.index].maxStage,
  });
}

export function newSession(seed: number): Session {
  let rng = seed >>> 0;
  const rand = () => {
    rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  const plan = GAUNTLET.map((stage) => {
    const enemies = stage.encounters[Math.floor(rand() * stage.encounters.length)];
    const pool = [...REWARD_POOL];
    const offers: string[] = [];
    while (offers.length < REWARD_CHOICES)
      offers.push(...pool.splice(Math.floor(rand() * pool.length), 1));
    return { enemies, offers };
  });
  const s: Session = {
    seed,
    index: 0,
    phase: 'battle',
    deck: [...STARTER_DECK],
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    bond: 0,
    plan,
    battle: null,
    records: [],
  };
  enterStage(s);
  return s;
}

/** 本场奖励里还能拿的牌：同名牌至多持有 MAX_COPIES 张。 */
export const rewardOffers = (s: Session) =>
  s.plan[s.index].offers.filter((id) => s.deck.filter((card) => card === id).length < MAX_COPIES);

/** 回合数超过该值视为僵持并判负，只用于脚本模拟。 */
export const ROUND_CAP = 30;

function closeBattle(s: Session, won: boolean) {
  const battle = s.battle!;
  const stage = GAUNTLET[s.index];
  s.records.push({
    label: stage.label,
    enemies: s.plan[s.index].enemies,
    won,
    hpBefore: s.hp,
    hpLost: battle.stats.hpLost,
    rounds: battle.stats.rounds,
    precise: battle.stats.precise,
    breaks: battle.stats.breaks,
    cancelled: battle.stats.cancelled,
    evolutions: battle.stats.evolutions,
    degenerations: battle.stats.degenerations,
  });
  s.hp = battle.hp;
  if (!won) {
    s.phase = 'lost';
    return;
  }
  s.bond = Math.min(BOND_CARRY, battle.bond);
  if (s.index === GAUNTLET.length - 1) s.phase = 'won';
  else if (stage.reward) s.phase = 'reward';
  else advance(s);
}

function advance(s: Session) {
  s.index++;
  enterStage(s);
}

/** 战斗中执行一个行动；战斗结束时自动进入奖励、下一场或结算。 */
export function sessionAct(s: Session, action: Action): boolean {
  if (s.phase !== 'battle' || !s.battle) return false;
  if (!applyAction(s.battle, action)) return false;
  if (s.battle.outcome !== 'ongoing') closeBattle(s, s.battle.outcome === 'won');
  return true;
}

/** 脚本模拟用：把僵持的战斗判负。 */
export function forfeit(s: Session) {
  if (s.phase === 'battle' && s.battle) closeBattle(s, false);
}

/** 选择一张奖励牌，或传 null 跳过。 */
export function takeReward(s: Session, id: string | null): boolean {
  if (s.phase !== 'reward') return false;
  if (id !== null) {
    if (!rewardOffers(s).includes(id)) return false;
    s.deck.push(id);
  }
  advance(s);
  return true;
}

/** 营地二选一：休息回复生命，或精简掉牌组里的一张牌。 */
export function campRest(s: Session): boolean {
  if (s.phase !== 'camp') return false;
  s.hp = Math.min(s.maxHp, s.hp + restAmount(s));
  beginBattle(s);
  return true;
}
export const restAmount = (s: Session) => Math.ceil(s.maxHp * (GAUNTLET[s.index].restBefore ?? 0));
export const MIN_DECK = 8;
export function campTrim(s: Session, deckIndex: number): boolean {
  if (s.phase !== 'camp' || s.deck.length <= MIN_DECK || !s.deck[deckIndex]) return false;
  s.deck.splice(deckIndex, 1);
  beginBattle(s);
  return true;
}
