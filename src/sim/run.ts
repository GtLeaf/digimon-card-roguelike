// 脚本模拟一整局：与界面共用 session 流程，营地固定休息，奖励按固定顺序挑选，
// 保证不同脚本的差异只来自战斗内的决定。
import { GAUNTLET } from '../game/content';
import {
  campRest,
  forfeit,
  newSession,
  rewardOffers,
  ROUND_CAP,
  sessionAct,
  takeReward,
} from '../game/session';
import type { BattleRecord } from '../game/session';
import type { Policy } from '../game/types';

export type { BattleRecord };

/** 各脚本共用的奖励挑选顺序。 */
const REWARD_PRIORITY = [
  'heatwave',
  'ram',
  'cannon',
  'detonate',
  'ember',
  'step',
  'roar',
  'rock',
  'twin',
  'fireball',
];

export interface RunResult {
  seed: number;
  won: boolean;
  /** 获胜的战斗场数。 */
  cleared: number;
  hpEnd: number;
  deck: string[];
  battles: BattleRecord[];
}

export function simulateRun(seed: number, makePolicy: () => Policy): RunResult {
  const policy = makePolicy();
  const s = newSession(seed);
  while (s.phase !== 'won' && s.phase !== 'lost') {
    if (s.phase === 'camp') campRest(s);
    else if (s.phase === 'reward') {
      const offers = rewardOffers(s);
      takeReward(s, REWARD_PRIORITY.find((id) => offers.includes(id)) ?? null);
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
    battles: s.records,
  };
}
