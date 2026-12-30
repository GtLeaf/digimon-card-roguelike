import { sounds } from './soundBank';
import type { SoundName } from './soundBank';
import { durationOf, render, SAMPLE_RATE } from './synthesis';
import type { Frame } from './replay';

export type { SoundName } from './soundBank';
export const soundLength = (name: SoundName) => durationOf(sounds[name]) / 1000;

const buffers = new WeakMap<BaseAudioContext, Map<SoundName, AudioBuffer>>();
/** 波形在第一次用到时算一次，之后直接用。 */
function bufferOf(ctx: BaseAudioContext, name: SoundName) {
  let bank = buffers.get(ctx);
  if (!bank) {
    bank = new Map();
    buffers.set(ctx, bank);
  }
  let buffer = bank.get(name);
  if (!buffer) {
    const samples = render(sounds[name]);
    buffer = ctx.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);
    bank.set(name, buffer);
  }
  return buffer;
}

/** 长的几个在慢手机上要算几十毫秒，能出声以后趁空一个个先算好，进化的那一下才不会卡。 */
const LONG = (Object.keys(sounds) as SoundName[]).filter((name) => soundLength(name) > 0.7);
function prepare(ctx: BaseAudioContext, [name, ...rest]: SoundName[]) {
  if (!name) return;
  bufferOf(ctx, name);
  setTimeout(prepare, 250, ctx, rest);
}

export function mixer(ctx: BaseAudioContext) {
  const master = ctx.createGain();
  master.gain.value = 0.88;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -5;
  limiter.knee.value = 4;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.09;
  master.connect(limiter).connect(ctx.destination);
  return master;
}

export function schedule(
  ctx: BaseAudioContext,
  out: AudioNode,
  name: SoundName,
  start: number,
  rate = 1,
) {
  const player = ctx.createBufferSource();
  player.buffer = bufferOf(ctx, name);
  player.playbackRate.value = rate;
  player.connect(out);
  player.start(start);
  return player;
}

export function playFrame({ cue, event, battle }: Frame, pitch = 1) {
  if (cue === 'evolve') {
    playSound(battle.tier >= 3 ? 'evolveFinal' : battle.tier === 2 ? 'evolveFull' : 'evolve');
    playSound('flip', 1, 315 + 65 * battle.tier);
  } else if (cue === 'hurt') {
    playSound((event.player ?? 0) >= 12 ? 'heavyHurt' : 'hurt');
    if (event.amount) playSound('shatter', 1, 18);
  } else playSound(cue, pitch);
}

const active = new Set<AudioBufferSourceNode>();
function silence() {
  for (const source of active) source.stop();
  active.clear();
  void context?.suspend();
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
  else silence();
}

let context: AudioContext | null = null;
let output: AudioNode;
let lastPlayed = 0;
const recent = new Map<SoundName, number>();
/** 浏览器要等玩家点过屏幕才允许出声，在那之前不创建。 */
function wake() {
  if (context) return context;
  if (typeof AudioContext === 'undefined' || navigator.userActivation?.hasBeenActive === false)
    return null;
  context = new AudioContext();
  output = mixer(context);
  setTimeout(prepare, 1200, context, LONG);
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

export function playSound(name: SoundName, rate = 1, delayMs = 0) {
  const asked = performance.now();
  const ctx = soundOn() ? wake() : null;
  if (!ctx || document.hidden) return;
  // 在相邻目标之间拖动时限频。按钮兜底音也不能盖住本次操作。
  lastPlayed = asked;
  const gap = name === 'target' ? 90 : name === 'bond' ? 140 : 20;
  if (asked - (recent.get(name) ?? -Infinity) < gap) return;
  recent.set(name, asked);
  const start = () => {
    if (!soundOn() || document.hidden) return;
    const node = schedule(ctx, output, name, ctx.currentTime + 0.005 + delayMs / 1000, rate);
    active.add(node);
    node.onended = () => active.delete(node);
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
    if (!button || button.closest('.tl-hand,.tl-loot') || performance.now() - lastPlayed < 30)
      return;
    playSound(button.matches('.tl-card') ? 'pick' : 'tap');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) silence();
  });
}
