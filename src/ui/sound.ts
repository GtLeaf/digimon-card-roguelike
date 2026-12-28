// 音效：全部用 Web Audio 现场合成，没有音频文件，离线包不会变大。
// 有音高的声音只用 E 小调五声音阶（E G A B D），几个叠在一起也不刺耳；进化与胜利把 G 升半音，听着更亮。
import type { Cue } from './cues';

/** thin 与 pulse 是 12.5% 与 25% 占空比的脉冲波，掌机里最常见的音色；噪声用来做打击与火焰。 */
type Wave = 'thin' | 'pulse' | 'square' | 'triangle' | 'noise';
interface Voice {
  wave: Wave;
  /** 音高（Hz）；给一组时一个接一个跳。噪声用它表示亮度，越低越闷。 */
  pitch: number | number[];
  /** 每个音的秒数。 */
  length: number;
  volume: number;
  /** 从 pitch 滑到这个音高。 */
  to?: number;
  /** 比整个音效的开头晚多少秒。 */
  at?: number;
  /** 渐强的秒数，默认一下子响起来。 */
  swell?: number;
}

const [E2, G2, A2, B2] = [82.4, 98, 110, 123.5];
const [E3, G3, A3, B3] = [164.8, 196, 220, 246.9];
const [E4, G4, A4, B4] = [329.6, 392, 440, 493.9];
const [D5, E5, G5, GS5, A5, B5] = [587.3, 659.3, 784, 830.6, 880, 987.8];
const [D6, E6, G6, B6, E7] = [1174.7, 1318.5, 1568, 1975.5, 2637];

const voice = (
  wave: Wave,
  pitch: Voice['pitch'],
  length: number,
  volume: number,
  more: Partial<Voice> = {},
): Voice => ({ wave, pitch, length, volume, ...more });

const SOUNDS = {
  // —— 操作 ——
  tap: [voice('thin', B5, 0.035, 0.3)],
  pick: [voice('thin', [B5, E6], 0.03, 0.26)],
  /** 刷卡：磁条划过读卡槽，末尾「嘀」一声。 */
  swipe: [
    voice('noise', 2500, 0.11, 0.44, { to: 12000, swell: 0.07 }),
    voice('pulse', E5, 0.08, 0.27, { to: E6, at: 0.08 }),
  ],
  deal: [0, 1, 2, 3, 4].map((i) => voice('noise', 7000 + i * 900, 0.03, 0.26, { at: i * 0.04 })),
  gain: [voice('pulse', [B5, E6, G6], 0.06, 0.2), voice('triangle', [E4, B4, E5], 0.06, 0.3)],

  // —— 打在敌人身上 ——
  claw: [
    voice('noise', 12000, 0.1, 0.83, { to: 2500 }),
    voice('square', 420, 0.09, 0.42, { to: 110 }),
  ],
  smash: [
    voice('noise', 4500, 0.26, 0.57, { to: 500 }),
    voice('triangle', 200, 0.24, 0.95, { to: 45 }),
    voice('square', 150, 0.12, 0.28, { to: 50 }),
  ],
  fire: [
    voice('noise', 9000, 0.1, 0.46, { to: 1500 }),
    voice('noise', 1500, 0.28, 0.63, { to: 5000, swell: 0.07 }),
    voice('triangle', 170, 0.18, 0.8, { to: 55 }),
  ],
  seal: [
    voice('pulse', E6, 0.12, 0.45, { to: E5 }),
    voice('noise', 9000, 0.1, 0.52, { to: 3500 }),
    voice('thin', [B6, G6, E6], 0.03, 0.24, { at: 0.05 }),
  ],
  spark: [
    voice('noise', 12000, 0.05, 0.59, { to: 5000 }),
    voice('thin', E6, 0.08, 0.48, { to: B5 }),
  ],
  clink: [
    voice('thin', B6, 0.08, 0.46),
    voice('thin', D6, 0.05, 0.38),
    voice('noise', 12000, 0.02, 0.47),
  ],
  burn: [
    voice('noise', 5000, 0.16, 0.41, { to: 1400, swell: 0.03 }),
    ...[0.03, 0.07, 0.12].map((at) => voice('noise', 12000, 0.02, 0.34, { at })),
    voice('pulse', E4, 0.12, 0.14, { to: E3 }),
  ],
  break: [
    voice('noise', 12000, 0.42, 0.47, { to: 900 }),
    voice('square', [E6, B5, G5, E5, B4, G4, E4], 0.034, 0.23),
    voice('triangle', 180, 0.22, 0.95, { to: 40 }),
  ],
  delay: [
    voice('pulse', B5, 0.09, 0.52, { to: E5 }),
    voice('pulse', A5, 0.13, 0.4, { to: D5, at: 0.1 }),
  ],
  hasten: [
    voice('pulse', E5, 0.09, 0.52, { to: B5 }),
    voice('pulse', G5, 0.13, 0.4, { to: E6, at: 0.1 }),
  ],
  kill: [
    voice('noise', 6000, 0.42, 0.5, { to: 400 }),
    voice('square', E5, 0.32, 0.26, { to: 55 }),
    voice('thin', [E7, B6, G6, B6, E6, G6, D6, B5, D6, E5], 0.032, 0.15, { at: 0.06 }),
  ],
  /** 掉落敌人牌：一串上行的亮音，像捡到东西。 */
  drop: [
    voice('pulse', [E5, B5, E6], 0.05, 0.36),
    voice('pulse', B6, 0.24, 0.3, { at: 0.15 }),
    voice('triangle', [E4, B4, E5], 0.05, 0.5),
  ],

  // —— 敌人蓄势或举盾 ——
  rage: [
    voice('square', [E2, G2, A2, B2], 0.055, 0.3),
    voice('pulse', [E3, G3, A3, B3], 0.055, 0.3),
  ],
  brace: [voice('triangle', E4, 0.14, 0.5, { to: B4 }), voice('pulse', E4, 0.13, 0.26, { to: B4 })],

  // —— 发生在搭档身上 ——
  hurt: [
    voice('noise', 5000, 0.2, 0.6, { to: 600 }),
    voice('square', 260, 0.2, 0.36, { to: 60 }),
    voice('triangle', 140, 0.2, 1, { to: 40 }),
  ],
  block: [
    voice('noise', 11000, 0.05, 0.57, { to: 6000 }),
    voice('pulse', A5, 0.16, 0.4),
    voice('thin', E6, 0.13, 0.3),
    voice('triangle', 220, 0.09, 0.8, { to: 110 }),
  ],
  /** 闪开：一阵风掠过。 */
  dodge: [
    voice('noise', 2200, 0.22, 0.62, { to: 11000, swell: 0.09 }),
    voice('thin', [B5, E6, B6], 0.045, 0.3, { at: 0.06 }),
  ],
  shield: [
    voice('triangle', E4, 0.12, 0.5, { to: B4 }),
    voice('pulse', [B4, E5], 0.06, 0.3, { at: 0.06 }),
  ],
  /** 正好挡住：先「当」一声，再拖一个亮音。 */
  precise: [
    voice('noise', 12000, 0.03, 0.52),
    voice('triangle', 220, 0.09, 1, { to: 110 }),
    voice('pulse', B5, 0.06, 0.54),
    voice('pulse', E6, 0.34, 0.62, { at: 0.06 }),
    voice('thin', E7, 0.28, 0.24, { at: 0.06 }),
  ],
  counter: [voice('pulse', [E5, B5, E6], 0.04, 0.31)],
  heal: [
    voice('triangle', [E5, G5, B5, E6, G6], 0.055, 0.38),
    voice('thin', [E6, G6, B6], 0.09, 0.04),
  ],
  cost: [voice('square', [E4, B3], 0.06, 0.32)],
  boost: [
    voice('pulse', [E4, B4, G4, D5, B4, E5, G5], 0.032, 0.34),
    voice('triangle', E4, 0.24, 0.5, { to: E5 }),
  ],
  /** 进化：音阶一层层往上爬，光柱散开时落在大三和弦上，和画面同长。 */
  evolve: [
    voice('noise', 600, 0.52, 0.34, { to: 9000, swell: 0.42 }),
    voice('pulse', [E4, G4, B4, E5, G4, B4, E5, G5, B4, E5, G5, B5, E5, G5, B5, E6], 0.032, 0.26),
    voice('noise', 12000, 0.3, 0.3, { to: 3000, at: 0.51 }),
    ...[E5, GS5, B5, E6].map((note) => voice('pulse', note, 0.6, 0.2, { at: 0.51 })),
    voice('triangle', E3, 0.5, 0.6, { at: 0.51 }),
  ],

  // —— 只有声音 ——
  charge: [voice('thin', [E5, G5, B5, E6], 0.032, 0.3)],
  cancel: [voice('pulse', [G5, D5], 0.055, 0.29)],
  /** 盖印：一声闷的，再亮一下。 */
  place: [
    voice('noise', 5000, 0.05, 0.5, { to: 900 }),
    voice('triangle', 330, 0.1, 0.8, { to: 110 }),
    voice('thin', [B5, E6], 0.06, 0.3, { at: 0.05 }),
  ],

  // —— 胜负 ——
  won: [
    voice('pulse', [B4, E5, GS5, B5], 0.09, 0.36),
    voice('pulse', E6, 0.5, 0.36, { at: 0.36 }),
    voice('thin', GS5, 0.5, 0.25, { at: 0.36 }),
    voice('triangle', [E3, E3, B3, B3], 0.09, 0.42),
    voice('triangle', E3, 0.45, 0.5, { at: 0.36 }),
  ],
  lost: [
    voice('pulse', [B4, A4, G4], 0.17, 0.34),
    voice('pulse', E4, 0.6, 0.38, { at: 0.51 }),
    voice('triangle', [B3, A3, G3], 0.17, 0.4),
    voice('triangle', E3, 0.6, 0.48, { at: 0.51 }),
  ],
  /** 整局通关，比单场胜利长一些。 */
  clear: [
    voice('pulse', [E5, E5, E5], 0.11, 0.32),
    voice('pulse', B5, 0.2, 0.36, { at: 0.33 }),
    voice('pulse', [GS5, B5], 0.11, 0.32, { at: 0.55 }),
    voice('pulse', E6, 0.8, 0.4, { at: 0.77 }),
    voice('thin', [B4, B4, B4], 0.11, 0.22),
    voice('thin', GS5, 0.2, 0.22, { at: 0.33 }),
    voice('thin', [E5, GS5], 0.11, 0.22, { at: 0.55 }),
    voice('thin', B5, 0.8, 0.25, { at: 0.77 }),
    voice('triangle', [E3, E3, E3, B3, B3, A3, B3], 0.11, 0.42),
    voice('triangle', E3, 0.8, 0.5, { at: 0.77 }),
  ],
} satisfies Record<string, Voice[]> & Record<Cue, Voice[]>;
export type SoundName = keyof typeof SOUNDS;

/** 一个音效从头到尾的秒数。 */
export const soundLength = (name: SoundName) =>
  Math.max(...SOUNDS[name].map((v: Voice) => (v.at ?? 0) + v.length * [v.pitch].flat().length));

interface Kit {
  noise: AudioBuffer;
  thin: PeriodicWave;
  pulse: PeriodicWave;
}
const kits = new WeakMap<BaseAudioContext, Kit>();
/** 脉冲波与噪声只需要做一次。 */
function kitOf(ctx: BaseAudioContext): Kit {
  const ready = kits.get(ctx);
  if (ready) return ready;
  const wave = (duty: number) => {
    const real = Float32Array.from({ length: 128 }, (_, n) =>
      n ? (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty) : 0,
    );
    return ctx.createPeriodicWave(real, new Float32Array(real.length));
  };
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const kit = { noise, thin: wave(0.125), pulse: wave(0.25) };
  kits.set(ctx, kit);
  return kit;
}

/** 噪声按这个亮度原速播放；更低就放慢，声音随之变闷。 */
const NOISE_PITCH = 12000;

function sing(ctx: BaseAudioContext, out: AudioNode, v: Voice, start: number, rate: number) {
  const kit = kitOf(ctx);
  const notes = [v.pitch].flat();
  const end = start + v.length * notes.length;
  let source: AudioScheduledSourceNode;
  let pitch: AudioParam;
  let unit = rate;
  if (v.wave === 'noise') {
    const player = ctx.createBufferSource();
    player.buffer = kit.noise;
    player.loop = true;
    source = player;
    pitch = player.playbackRate;
    unit = rate / NOISE_PITCH;
  } else {
    const player = ctx.createOscillator();
    if (v.wave === 'thin' || v.wave === 'pulse') player.setPeriodicWave(kit[v.wave]);
    else player.type = v.wave;
    source = player;
    pitch = player.frequency;
  }
  notes.forEach((note, i) => pitch.setValueAtTime(note * unit, start + i * v.length));
  if (v.to) pitch.exponentialRampToValueAtTime(v.to * unit, end);

  // 单个音从头衰减到尾；一组音保持音量，唱到最后一个才收。
  const level = ctx.createGain();
  level.gain.setValueAtTime(0, start);
  level.gain.linearRampToValueAtTime(v.volume, start + (v.swell ?? 0.003));
  if (notes.length > 1) level.gain.setValueAtTime(v.volume, end - v.length);
  level.gain.exponentialRampToValueAtTime(0.001, end);
  source.connect(level).connect(out);
  source.start(start);
  source.stop(end + 0.01);
}

/** 总音量，并滤掉手机小喇叭上刺耳的高频。 */
export function mixer(ctx: BaseAudioContext) {
  const soft = ctx.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 7500;
  const master = ctx.createGain();
  master.gain.value = 0.42;
  soft.connect(master).connect(ctx.destination);
  return soft;
}
/** 把一个音效排到 start 秒；rate 整体升高或降低音高。 */
export function schedule(
  ctx: BaseAudioContext,
  out: AudioNode,
  name: SoundName,
  start: number,
  rate = 1,
) {
  for (const v of SOUNDS[name]) sing(ctx, out, v, start + ((v as Voice).at ?? 0), rate);
}

/** 开关单独存一项，不和对局存档混在一起。 */
const KEY = 'digimon-journey-sound';
const stored = () => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};
let enabled: boolean | null = null;
export const soundOn = () => (enabled ??= stored());
export function setSound(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // 存不下时只在这次打开期间有效。
  }
  if (on) playSound('gain');
  else void context?.suspend();
}

let context: AudioContext | null = null;
let output: AudioNode;
let lastPlayed = 0;
let lastName: SoundName | null = null;
/** 浏览器要等玩家点过屏幕才允许出声，在那之前不创建。 */
function wake() {
  if (context) return context;
  if (typeof AudioContext === 'undefined' || navigator.userActivation?.hasBeenActive === false)
    return null;
  context = new AudioContext();
  output = mixer(context);
  return context;
}

/** 声音晚了这么多毫秒就不补放，免得攒成一串。 */
const TOO_LATE = 150;
/** 这么久没人碰也没有声音就停下来，给手机省电；手指再碰到屏幕时叫醒。 */
const IDLE = 30_000;
let idle: ReturnType<typeof setTimeout>;
function restLater() {
  clearTimeout(idle);
  idle = setTimeout(() => void context?.suspend(), IDLE);
}

export function playSound(name: SoundName, rate = 1) {
  const asked = performance.now();
  // 同一声几乎同时要两次，只响一次。
  if (name === lastName && asked - lastPlayed < 20) return;
  lastPlayed = asked;
  lastName = name;
  const ctx = soundOn() ? wake() : null;
  // 切到后台时回放可能还没播完，不出声。
  if (!ctx || document.hidden) return;
  const start = () => {
    schedule(ctx, output, name, ctx.currentTime + 0.005, rate);
    restLater();
  };
  if (ctx.state === 'running') return start();
  ctx.resume().then(
    () => performance.now() - asked < TOO_LATE && start(),
    () => {},
  );
}

/** 手指一碰屏幕就准备好出声；每个按钮都有一声轻响，已经有自己声音的不重复；切到后台时停掉。 */
export function startSound() {
  const ready = () => {
    const ctx = soundOn() ? wake() : null;
    if (!ctx) return;
    ctx.resume().catch(() => {});
    restLater();
  };
  for (const touch of ['pointerdown', 'pointerup', 'touchend', 'keydown'])
    window.addEventListener(touch, ready, { passive: true });
  window.addEventListener('click', ({ target }) => {
    const button = target instanceof Element && target.closest('button');
    if (!button || performance.now() - lastPlayed < 30) return;
    playSound(button.matches('.tl-card') ? 'pick' : 'tap');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void context?.suspend();
  });
}
