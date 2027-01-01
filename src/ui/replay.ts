// 结算回放：规则层一次算完整个行动，这里把经过逐条播给玩家看，先后与因果才看得清。
import { useCallback, useEffect, useState } from 'react';
import type { Action, Battle, BattleEvent, EventKind } from '../game/types';
import type { Cast, Cue } from './cues';

export interface Frame {
  event: BattleEvent;
  /** 这件事刚发生时的战斗状态。 */
  battle: Battle;
  /** 听起来、看起来是哪一种。 */
  cue: Cue;
}
export interface Replay {
  id: number;
  action: Action;
  /** 行动之前的战斗状态。 */
  before: Battle;
  frames: Frame[];
  cast: Cast | null;
}

/** 出牌后先停这么久，让牌飞到场上。 */
const WINDUP = 200;
const PACE: Record<EventKind, number> = {
  hit: 340,
  burn: 340,
  seal: 160,
  break: 520,
  cancel: 380,
  shift: 380,
  kill: 480,
  drop: 620,
  rage: 480,
  attack: 480,
  dodge: 420,
  act: 360,
  shield: 300,
  precise: 460,
  counter: 300,
  heal: 320,
  cost: 260,
  evolve: 1150,
  energy: 260,
  endure: 620,
};

/** 玩家在系统里开启「减弱动态效果」时不逐条播放。 */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** step 为 -1 时是出牌的起手，等于 frames.length 时播放完毕。 */
export function useReplay(replay: Replay | null) {
  const [state, setState] = useState({ id: 0, step: -1, seen: 0 });
  const total = replay?.frames.length ?? 0;
  const id = replay?.id ?? 0;
  const { step, seen } = state.id === id ? state : { step: -1, seen: 0 };
  const playing = !!replay && !calm() && step < total;

  useEffect(() => {
    if (!playing || !replay) return;
    const current = replay.frames[step]?.event;
    const following = replay.frames[step + 1]?.event;
    const wait =
      step < 0
        ? replay.action.type === 'play'
          ? WINDUP
          : 0
        : // 连续命中同一个敌人时加快节奏。
          current!.kind === 'hit' && following?.kind === 'hit' && following.enemy === current!.enemy
          ? current!.source === 'twin'
            ? 100
            : 170
          : PACE[current!.kind];
    const timer = setTimeout(() => setState({ id, step: step + 1, seen: step + 2 }), wait);
    return () => clearTimeout(timer);
  }, [replay, id, step, playing]);

  const skip = useCallback(
    () => setState((last) => ({ id, step: total, seen: last.id === id ? last.seen : 0 })),
    [id, total],
  );
  return {
    step,
    playing,
    /** 逐条播过的件数；跳过的不算，免得剩下的飘字和效果一起冒出来。 */
    seen,
    /** 正在发生的一件事；没有在播放时为 null。 */
    frame: playing && step >= 0 ? replay!.frames[step] : null,
    /** 播放期间显示的战斗状态。 */
    shown: playing ? (replay!.frames[step]?.battle ?? replay!.before) : null,
    skip,
  };
}
