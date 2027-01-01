import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, cardEffect, cloneBattle, startBattle } from '../src/game/battle';
import { CARDS } from '../src/game/content';
import type { Action, Battle, BattleEvent, EnemyActionDef } from '../src/game/types';
import { castOf, cueOf, mainCue, pitchOf, strikeCue } from '../src/ui/cues';
import type { Cue } from '../src/ui/cues';
import { EFFECTS, FRAME_MS, GRID, paint } from '../src/ui/effects';
import type { Frame } from '../src/ui/replay';
import { loadSave, storeSave } from '../src/ui/save';
import { soundLength } from '../src/ui/sound';

/** 一场手牌固定的战斗，对面站着两个木桩。 */
function setup(hand: string[], actions: EnemyActionDef[] = []): Battle {
  const dummy = { id: 'dummy', name: '木桩', hp: 100, poise: 10 };
  const b = startBattle({
    seed: 1,
    deck: Array.from({ length: 12 }, () => 'claw'),
    enemies: [
      { ...dummy, pattern: [actions] },
      { ...dummy, pattern: [[]] },
    ],
    hp: 80,
    maxHp: 80,
  });
  b.hand = hand.map((id, index) => ({ uid: 100 + index, id }));
  return b;
}
/** 和 App.tsx 一样记下一次行动的经过。 */
function record(b: Battle, action: Action) {
  const before = cloneBattle(b);
  const strike = strikeCue(before, action);
  const frames: Frame[] = [];
  const done = applyAction(b, action, (event, now) => {
    const battle = cloneBattle(now);
    frames.push({ event, battle, cue: cueOf(event, battle, strike) });
  });
  expect(done).toBe(true);
  return { frames, cues: frames.map((frame) => frame.cue), cast: castOf(before, action, frames) };
}
const play = (b: Battle, target = 0, at?: number) =>
  record(b, { type: 'play', uid: b.hand[0].uid, target, at });

describe('提示', () => {
  it('每张牌的两面打出后都有声音', () => {
    for (const id of Object.keys(CARDS))
      for (const evolved of [false, true]) {
        const b = setup([id]);
        b.evolved = evolved;
        const { cues, cast } = play(b, 0, cardEffect(b, id).seal ? 6 : undefined);
        const heard = cast ? [...cues, cast.cue] : cues;
        expect(heard.length, id).toBeGreaterThan(0);
        for (const cue of heard) expect(soundLength(cue), `${id} ${cue}`).toBeGreaterThan(0);
      }
  });

  it('普通攻击是爪痕，冲击大的是重击，会烧的是火', () => {
    expect(play(setup(['claw'])).cues).toEqual(['claw']);
    expect(play(setup(['rock'])).cues).toEqual(['smash']);
    expect(play(setup(['fireball'])).cues[0]).toBe('fire');
    const hurt = setup(['fang']);
    hurt.hp = 50;
    expect(play(hurt).cues).toEqual(['bite', 'heal']);
  });

  it('双枪先响一枪大的，再补一枪小的', () => {
    const b = setup(['finale']);
    Object.assign(b, { partner: 'impmon', route: 'matador', tier: 3, evolved: true, charge: 1 });
    expect(play(b).cues).toEqual(['shot', 'shot', 'echo', 'echo']);
  });

  it('同一类事按结果分开：挡住与受伤、推迟与提前、强化与举盾', () => {
    const b = setup(
      [],
      [
        { at: 1, name: '战吼', strength: 2 },
        { at: 2, name: '举盾', shield: 5 },
      ],
    );
    const cue = (event: Partial<BattleEvent> & Pick<BattleEvent, 'kind'>) =>
      cueOf({ text: '', enemy: 0, ...event }, b, 'claw');
    expect(cue({ kind: 'attack', player: 0 })).toBe('block');
    expect(cue({ kind: 'attack', player: 3 })).toBe('hurt');
    expect(cue({ kind: 'shift', amount: 1 })).toBe('delay');
    expect(cue({ kind: 'shift', amount: -1 })).toBe('hasten');
    expect(cue({ kind: 'act', action: 0 })).toBe('rage');
    expect(cue({ kind: 'act', action: 1 })).toBe('brace');
    expect(cue({ kind: 'hit', amount: 0 })).toBe('clink');
    expect(cue({ kind: 'hit', amount: 5, source: 'seal' })).toBe('seal');
    expect(cue({ kind: 'hit', amount: 5, source: 'passive' })).toBe('spark');
    expect(cue({ kind: 'dodge' })).toBe('dodge');
    expect(cue({ kind: 'drop' })).toBe('drop');
  });

  it('只影响之后的牌也有提示：强化落在自己身上，添火落在选中的敌人身上', () => {
    expect(play(setup(['roar'])).cast).toEqual({ cue: 'boost', who: 'ally', step: 0 });
    const b = setup(['overheat']);
    b.evolved = true;
    expect(play(b, 1).cast).toEqual({ cue: 'burn', who: 1, step: 0 });
    expect(play(setup(['claw'])).cast).toBeNull();
    expect(record(setup([]), { type: 'end' }).cast).toBeNull();
  });

  it('盖印声与符印出现在同一刻', () => {
    const hit = (at: number) => [{ at, name: '攻击', damage: 5 }];
    // 符咒耗时 2：时刻 1 的攻击在放下之前，时刻 2 的攻击在放下之后。
    const late = play(setup(['charm'], hit(1)), 0, 6);
    expect(late.cues).toEqual(['hurt']);
    expect(late.cast?.step).toBe(1);
    const early = play(setup(['charm'], hit(2)), 0, 6);
    expect(early.cues).toEqual(['hurt']);
    expect(early.cast?.step).toBe(0);
    expect(early.frames[0].battle.seals).toHaveLength(1);
  });

  it('连续打中时一下比一下高，重的更低沉', () => {
    const { frames, cues } = play(setup(['flurry']));
    expect(cues).toEqual(['claw', 'claw', 'claw']);
    const pitch = frames.map((_, step) => pitchOf(frames, step));
    expect(pitch[1]).toBeGreaterThan(pitch[0]);
    expect(pitch[2]).toBeGreaterThan(pitch[1]);
    const heavy = frames.map((frame) => ({ ...frame, event: { ...frame.event, amount: 40 } }));
    expect(pitchOf(heavy, 0)).toBeLessThan(pitch[0]);
  });

  it('不逐条播放时只挑最要紧的一声', () => {
    const { frames } = play(setup(['charm'], [{ at: 2, name: '攻击', damage: 5 }]), 0, 6);
    expect(mainCue(frames)).toBe('hurt');
    expect(mainCue([])).toBeUndefined();
  });
});

describe('音效与打击效果', () => {
  const cues = Object.keys(EFFECTS) as Cue[];

  it('每一下都短：效果不超过 0.4 秒，声音不超过 0.45 秒', () => {
    for (const cue of cues) {
      expect(EFFECTS[cue]!.frames * FRAME_MS, cue).toBeLessThanOrEqual(400);
      expect(soundLength(cue), cue).toBeLessThanOrEqual(0.45);
    }
    // 进化有自己的画面，声音与它同长。
    expect(soundLength('evolve')).toBeLessThan(1.15);
  });

  it('每一帧都画得出东西，且落在画布里', () => {
    for (const cue of cues)
      for (let frame = 0; frame < EFFECTS[cue]!.frames; frame++)
        for (const seed of [1, 2, 77]) {
          let cells = 0;
          const pen = {
            fillStyle: '',
            clearRect() {},
            fillRect(x: number, y: number, w: number, h: number) {
              expect(this.fillStyle, `${cue} 第 ${frame} 帧`).toMatch(/^#[0-9a-f]{6}$/);
              const inside = (from: number, size: number) =>
                Math.max(0, Math.min(GRID, from + size) - Math.max(0, from));
              cells += inside(x, w) * inside(y, h);
            },
          };
          paint(pen as unknown as CanvasRenderingContext2D, EFFECTS[cue]!, frame, seed);
          expect(cells, `${cue} 第 ${frame} 帧`).toBeGreaterThan(0);
        }
  });
});

describe('音效开关', () => {
  const KEY = 'digimon-journey-sound';
  let store: Record<string, string>;
  /** 重新载入模块，相当于刷新页面。 */
  const reload = async () => {
    vi.resetModules();
    return import('../src/ui/sound');
  };
  beforeEach(() => {
    store = {};
    globalThis.localStorage = {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => void (store[key] = value),
    } as Storage;
  });

  it('默认打开，关掉后刷新仍是关的，不影响对局存档', async () => {
    storeSave({
      session: null,
      partner: 'renamon',
      runs: 3,
      wins: 1,
      seen: [],
      found: [],
      bosses: [],
    });
    const save = loadSave();
    const first = await reload();
    expect(first.soundOn()).toBe(true);
    first.setSound(false);
    expect(first.soundOn()).toBe(false);
    expect(store[KEY]).toBe('off');
    expect((await reload()).soundOn()).toBe(false);
    expect(loadSave()).toEqual(save);
  });

  it('本机存不下设置、浏览器没有 Web Audio 时也不出错', async () => {
    globalThis.localStorage = {
      getItem() {
        throw new Error('禁止访问');
      },
      setItem() {
        throw new Error('禁止访问');
      },
    } as unknown as Storage;
    const { soundOn, setSound, playSound } = await reload();
    expect(soundOn()).toBe(true);
    setSound(false);
    expect(soundOn()).toBe(false);
    setSound(true);
    expect(() => playSound('claw')).not.toThrow();
  });
});
