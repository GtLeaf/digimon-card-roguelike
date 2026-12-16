import { useCallback, useRef } from 'react';
import type { Action } from '../game/types';

/** 操作提示音：出牌 440Hz，其余操作 620Hz。首次播放时才创建 AudioContext。 */
export function useActionSound(enabled: boolean, onError: (message: string) => void) {
  const audio = useRef<AudioContext | null>(null);
  return useCallback(
    (action: Action) => {
      if (!enabled) return;
      try {
        audio.current ??= new AudioContext();
        const ctx = audio.current;
        void ctx.resume();
        const osc = ctx.createOscillator(),
          gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.value = action.type === 'play' ? 440 : 620;
        gain.gain.setValueAtTime(0.035, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
        osc.start();
        osc.stop(ctx.currentTime + 0.13);
      } catch {
        onError('声音无法播放，游戏仍可继续。');
      }
    },
    [enabled, onError],
  );
}
