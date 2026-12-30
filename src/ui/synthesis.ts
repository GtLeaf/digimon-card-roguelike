// 短音效按需生成一次，手机播放和离线导出使用同一份波形。所有时间以毫秒表示。
export const SAMPLE_RATE = 44100;
const samples = (ms: number) => Math.round((ms * SAMPLE_RATE) / 1000);
const radians = (2 * Math.PI) / SAMPLE_RATE;

interface Layer {
  start: number;
  duration: number;
  level: number;
  from: number;
  to: number;
  attack: number;
  texture: 'tone' | 'noise';
  color: number;
}

export type Patch = Layer[];
export function tone(
  start: number,
  duration: number,
  level: number,
  from: number,
  to = from,
  attack = 2,
  color = 0,
): Layer {
  return { start, duration, level, from, to, attack, texture: 'tone', color };
}

// 扫频带通噪声，带宽越窄越像气流或刃鸣，越宽越像纸张和碎屑。
export function air(
  start: number,
  duration: number,
  level: number,
  from: number,
  to: number,
  attack = 2,
  width = 0.65,
): Layer {
  return { start, duration, level, from, to, attack, texture: 'noise', color: width };
}

export const durationOf = (layers: Patch) => Math.max(...layers.map((l) => l.start + l.duration));

// 正弦载波加短促的频率调制。噪声用固定种子，预览与游戏的颗粒细节一致。
export function render(layers: Patch) {
  const out = new Float32Array(samples(durationOf(layers)));
  let seed = 1977;
  for (const l of layers) {
    const offset = samples(l.start);
    const n = samples(l.duration);
    const attack = Math.max(1, samples(l.attack));
    const decay = Math.exp(-5.4 / (n - attack));
    const sweep = (l.to / l.from) ** (1 / n);
    let freq = l.from,
      phase = 0,
      env = 1,
      low = 0,
      band = 0;
    for (let i = 0; i < n; i++) {
      const level = i < attack ? i / attack : (env *= decay);
      let x;
      if (l.texture === 'noise') {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        const white = seed / 2147483648 - 1;
        // 两次半步更新，避免高频扫动失稳。
        const k = freq * radians * 0.5;
        for (let j = 0; j < 2; j++) {
          low += k * band;
          band += k * (white - low - l.color * band);
        }
        x = band * Math.sqrt((l.color * 18000) / freq);
      } else {
        phase += freq * radians;
        // 不带调制的纯音占大半，少算一次正弦。
        x = Math.sin(l.color ? phase + l.color * env * Math.sin(phase * 2.01) : phase);
      }
      out[offset + i] += x * level * l.level * Math.min(1, (n - 1 - i) / 60);
      freq *= sweep;
    }
  }
  // 留出叠音余量，柔化冲击瞬间的尖峰。
  for (let i = 0; i < out.length; i++) out[i] = 0.66 * Math.tanh(out[i]);
  return out;
}
