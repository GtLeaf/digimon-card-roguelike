// 打击效果：每种提示一段像素动画，一帧一帧画在 64×64 的小画布上，每格和立绘的像素差不多大。
// 画布正中对着数码兽的身体中央。颜色沿用界面的意思：红是攻击，蓝是防守，紫是符印与推迟，青是数据，粉是噬能。
import type { Cue } from './cues';

export const GRID = 64;
/** 每帧的毫秒数。 */
export const FRAME_MS = 45;
const MID = GRID / 2;

/** 填一块；坐标与大小都会取整，保证每格清晰。 */
export type Put = (color: string, x: number, y: number, w?: number, h?: number) => void;
/** 0～1 之间的随机数。每帧重新从同一个种子开始，同一颗碎片前后帧才对得上。 */
type Random = () => number;
interface Effect {
  frames: number;
  draw: (put: Put, frame: number, random: Random) => void;
}

const INK = '#171321';
const WHITE = '#ffffff';
const CREAM = '#fff3b8';
const GOLD = '#ffd033';
const ORANGE = '#ff8a2a';
const RED = '#e2412c';
const BLUE = '#2c7bd1';
const SKY = '#9ed2ff';
const VIOLET = '#7d4fd6';
const LILAC = '#dcbcff';
const CYAN = '#7be9f4';
const GREEN = '#58d168';
const MINT = '#d3fbd8';
const PINK = '#ff8fd8';

const square = (put: Put, color: string, x: number, y: number, size: number) =>
  size >= 1 && put(color, x - size / 2, y - size / 2, size, size);

/** 圆团。 */
function ball(put: Put, color: string, x: number, y: number, radius: number) {
  for (let row = -Math.ceil(radius); row < radius; row++) {
    const half = Math.round(Math.sqrt(Math.max(0, radius ** 2 - (row + 0.5) ** 2)));
    if (half) put(color, Math.round(x) - half, Math.round(y) + row, half * 2);
  }
}

/** 三道爪痕，斜着划过身体；side 决定往哪边划。 */
function claws(put: Put, frame: number, side: number, long: number) {
  const [from, to, thin] = [
    [0, 0.5, 0],
    [0, 1, 0],
    [0.2, 1, 0],
    [0.45, 1, 1],
    [0.7, 1, 2],
  ][frame];
  for (const color of [RED, WHITE])
    for (const lane of [-1, 0, 1])
      for (let i = 0; i <= long; i++) {
        const t = i / long;
        const bend = Math.sin(Math.PI * t);
        const wide = Math.round(bend * (lane ? 5 : 6)) - thin;
        if (t < from || t > to || wide < 1) continue;
        const x = lane * 12 + long / 2 - 2 - i + bend * 5;
        const rim = color === RED ? 1 : 0;
        const left = side > 0 ? x : -x - wide;
        put(color, MID + left - rim, MID - long / 2 + i + lane * 4, wide + rim * 2);
      }
}

/** 星形闪光；hollow 以内挖空，只留外圈。 */
function star(
  put: Put,
  radius: number,
  spikes: number,
  depth: number,
  colors: string[],
  hollow = 0,
) {
  for (let y = -31; y < 32; y++)
    for (let x = -31; x < 32; x++) {
      const angle = Math.atan2(y + 0.5, x + 0.5);
      const edge = radius * (1 - depth * Math.abs(Math.sin((angle * spikes) / 2)));
      const reach = Math.hypot(x + 0.5, y + 0.5) / edge;
      if (reach < 1 && reach >= hollow)
        put(
          colors[Math.min(colors.length - 1, Math.floor(reach * colors.length))],
          MID + x,
          MID + y,
        );
    }
}

/** 向四周飞散的碎片。 */
function debris(
  put: Put,
  random: Random,
  frame: number,
  count: number,
  colors: string[],
  speed: number,
  size: number,
  fall = 0,
) {
  for (let i = 0; i < count; i++) {
    const angle = ((i + random() * 0.8) / count) * Math.PI * 2;
    const far = (6 + frame * speed) * (0.7 + random() * 0.6);
    square(
      put,
      colors[i % colors.length],
      MID + Math.cos(angle) * far,
      MID + Math.sin(angle) * far + frame * frame * fall,
      Math.round(size * (0.7 + random() * 0.6)) - frame * 0.6,
    );
  }
}

/** 盾形每一行的半宽。 */
const shieldHalf = (y: number, size: number) =>
  y < size * 0.25 ? size * 0.8 : size * 0.8 * Math.sqrt(Math.max(0, 1 - (y / size - 0.25) / 0.8));
/** 盾牌：从下往上亮到 rise（0～1），fill 为盾面颜色。 */
function shieldShape(put: Put, size: number, rise: number, edge: string, fill?: string) {
  for (let y = -size; y <= size; y++) {
    if (y < size - rise * size * 2) continue;
    const half = Math.round(shieldHalf(y, size));
    if (half < 1) continue;
    if (fill) put(fill, MID - half, MID + y, half * 2);
    const rim = y < -size + 2 ? half : 2;
    const next = Math.round(shieldHalf(y + 1, size));
    const side = Math.max(rim, half - next + 1);
    put(edge, MID - half, MID + y, side);
    put(edge, MID + half - side, MID + y, side);
  }
}
/** 斜着扫过盾面的一道亮光。 */
function glint(put: Put, size: number, at: number) {
  for (let y = -size + 2; y < size; y++) {
    const half = Math.round(shieldHalf(y, size)) - 2;
    const x = at - y * 0.6;
    if (x > -half && x + 4 < half) put(WHITE, MID + x, MID + y, 4);
  }
}

/** 一个朝上的尖角。 */
function chevron(put: Put, color: string, x: number, y: number, size: number) {
  for (let i = -size; i <= size; i++) put(color, x + i, y + Math.abs(i), 1, 3);
}

/** 时间被推开的流线；way 为 1 时向后推，-1 时往前拉。 */
function rush(put: Put, frame: number, random: Random, way: number) {
  for (let i = 0; i < 6; i++) {
    const y = MID - 22 + i * 9 + random() * 3;
    const head = (-26 + random() * 16 + frame * 9) * way;
    const tail = 10 + random() * 14;
    const left = way > 0 ? head - tail : head;
    put(VIOLET, MID + left, y, tail, 3);
    if (frame < 5) put(LILAC, MID + (way > 0 ? head - tail * 0.5 : head), y, tail * 0.5, 3);
  }
  if (frame > 0)
    for (const step of [0, 1]) {
      const x = MID + (-10 + frame * 5 + step * 13) * way;
      for (let i = -10; i <= 10; i++)
        put(step ? WHITE : LILAC, way > 0 ? x - Math.abs(i) : x + Math.abs(i) - 6, MID + i, 6, 1);
    }
}

/** 枪火：一道横光带着十字闪光；size 小的是补的那一枪。 */
function muzzle(put: Put, f: number, random: Random, size: number) {
  const long = [14, 31, 28, 20, 12, 6][f] * size;
  const fat = [3, 7, 5, 3, 2, 1][f] * size;
  put(f < 2 ? WHITE : GOLD, MID - long, MID - fat / 2, long * 2, fat);
  star(put, long, 4, 0.78, f < 2 ? [WHITE, CREAM] : [WHITE, CREAM, GOLD, ORANGE]);
  if (f > 0) debris(put, random, f, size < 1 ? 4 : 9, [CREAM, GOLD, ORANGE], 5, 4, 0.3);
}

export const EFFECTS: Partial<Record<Cue, Effect>> = {
  claw: { frames: 5, draw: (put, f, random) => claws(put, f, random() < 0.5 ? 1 : -1, 40) },
  hurt: { frames: 5, draw: (put, f) => claws(put, f, 1, 46) },
  smash: {
    frames: 7,
    draw(put, f, random) {
      if (f === 0) star(put, 14, 8, 0.5, [WHITE]);
      if (f === 1) star(put, 31, 8, 0.55, [WHITE, WHITE, CREAM, GOLD]);
      if (f === 2) star(put, 31, 8, 0.45, [WHITE, CREAM, GOLD, ORANGE], 0.45);
      if (f === 3) star(put, 31, 8, 0.35, [GOLD, ORANGE], 0.8);
      if (f > 1) debris(put, random, f, 9, [CREAM, GOLD, ORANGE], 4.5, 7, 0.35);
    },
  },
  fire: {
    frames: 8,
    draw(put, f, random) {
      // 一团团火球炸开、上升，越到后面越小越红；外圈总比里面暗。
      const swell = [0.7, 1, 1, 0.9, 0.7, 0.45, 0.25, 0.12][f];
      const puffs = Array.from({ length: 16 }, () => {
        const angle = random() * Math.PI * 2;
        const far = (6 + f * 2.7) * (0.25 + random() * 0.85);
        return {
          x: MID + Math.cos(angle) * far * 1.1,
          y: MID + 5 + Math.sin(angle) * far * 0.85 - f * f * (0.2 + random() * 0.3),
          size: (6.5 + random() * 4.5) * swell,
          heat: f * 0.1 + random() * 0.2,
        };
      });
      const tones = [WHITE, CREAM, GOLD, ORANGE, RED];
      for (const [grow, cooler] of [
        [2 * Math.min(1, swell + 0.1), 0.42],
        [0, 0.2],
        [-3, 0],
      ])
        for (const { x, y, size, heat } of puffs)
          if (size + grow >= 1)
            ball(put, tones[Math.min(4, Math.floor((heat + cooler) * 5))], x, y, size + grow);
    },
  },
  bite: {
    frames: 6,
    draw(put, f, random) {
      // 上下两排尖牙合拢，再溅出血珠。
      const gap = [20, 9, 0, 0, 2, 5][f];
      const thin = f < 4 ? 0 : (f - 3) * 2;
      for (const way of [-1, 1])
        for (const [x, tall] of [
          [-18, 11],
          [-9, 20],
          [0, 9],
          [9, 20],
          [18, 11],
        ])
          for (let i = 0; i < tall; i++) {
            const wide = Math.round((1 - i / tall) * 8) - thin;
            if (wide < 1) continue;
            const y = MID + way * (gap + tall - i - (tall > 11 ? 3 : 0));
            put(f < 3 ? WHITE : i % 4 ? CREAM : RED, MID + x - wide / 2, y, wide);
          }
      if (f > 1) debris(put, random, f, 10, [RED, '#a3172e'], 4.5, 5, 0.5);
    },
  },
  shot: { frames: 6, draw: (put, f, random) => muzzle(put, f, random, 1) },
  echo: { frames: 5, draw: (put, f, random) => muzzle(put, f + 1, random, 0.55) },
  burn: {
    frames: 7,
    draw(put, f, random) {
      const grow = [0.5, 0.9, 1, 0.9, 0.7, 0.45, 0.25][f];
      for (let i = 0; i < 8; i++) {
        const x = MID - 21 + i * 6 + random() * 2;
        const tall = (13 + random() * 13) * grow;
        const foot = MID + 28 - f * 2.4 - random() * 5;
        const sway = f % 2 ? 1 : -1;
        for (let y = 0; y < tall; y++) {
          const t = y / tall;
          const wide = Math.round((1 - t) * 7 * Math.min(1, grow + 0.2)) + (t < 0.9 ? 1 : 0);
          const left = x - wide / 2 + (t > 0.5 ? sway : 0);
          put(t > 0.7 ? RED : ORANGE, left, foot - y, wide);
          if (wide > 3 && t < 0.55) put(t < 0.25 ? CREAM : GOLD, left + 1, foot - y, wide - 2);
        }
      }
    },
  },
  seal: {
    frames: 6,
    draw(put, f, random) {
      const reach = [8, 17, 24, 28, 30, 31][f];
      const thick = [8, 5, 4, 3, 2, 1][f];
      for (let i = 0; i < reach; i++)
        for (const [x, y] of [
          [i, i - reach],
          [reach - i, i],
          [-i, reach - i],
          [i - reach, -i],
        ])
          square(put, f < 2 ? WHITE : f < 4 ? LILAC : VIOLET, MID + x, MID + y, thick);
      if (f < 4) star(put, [10, 16, 12, 6][f], 4, 0.75, [WHITE, LILAC]);
      if (f > 1) debris(put, random, f, 8, [LILAC, WHITE, VIOLET], 4, 5);
    },
  },
  spark: {
    frames: 5,
    draw: (put, f) =>
      star(put, [12, 26, 20, 12, 5][f], 4, 0.82, f < 2 ? [WHITE] : [WHITE, CREAM, GOLD]),
  },
  counter: {
    frames: 6,
    draw: (put, f) => star(put, [12, 24, 31, 28, 18, 8][f], 4, 0.86, [WHITE, CREAM, GOLD]),
  },
  clink: {
    frames: 4,
    draw(put, f, random) {
      star(put, [14, 18, 10, 5][f], 4, 0.8, [WHITE, SKY]);
      debris(put, random, f, 5, [SKY, WHITE], 5, 3, 0.5);
    },
  },
  break: {
    frames: 8,
    draw(put, f, random) {
      if (f === 0) star(put, 31, 4, 0.8, [WHITE, WHITE, CREAM]);
      if (f === 1) star(put, 31, 12, 0.35, [WHITE, CREAM, GOLD]);
      if (f === 2) star(put, 31, 12, 0.3, [CREAM, GOLD], 0.6);
      // 裂片：一头尖的碎块，边飞边落。
      if (f > 0)
        for (let i = 0; i < 12; i++) {
          const angle = ((i + random() * 0.7) / 12) * Math.PI * 2;
          const far = (8 + f * 3.8) * (0.7 + random() * 0.45);
          const size = Math.round((11 - f) * (0.7 + random() * 0.5));
          const x = MID + Math.cos(angle) * far;
          const y = MID + Math.sin(angle) * far + f * f * 0.3;
          const color = [WHITE, CREAM, GOLD][i % 3];
          for (let row = 0; row < size; row++)
            put(
              color,
              x - (i % 2 ? row : size - row) / 2,
              y - size / 2 + row,
              1 + (size - row) * 0.7,
            );
        }
    },
  },
  delay: { frames: 6, draw: (put, f, random) => rush(put, f, random, 1) },
  hasten: { frames: 6, draw: (put, f, random) => rush(put, f, random, -1) },
  kill: {
    frames: 8,
    draw(put, f, random) {
      // 化作数据：身体碎成方块往上飘散。
      for (let i = 0; i < 34; i++) {
        const x = (random() - 0.5) * 38;
        const y = (random() - 0.5) * 44;
        const age = Math.max(0, f - random() * 2.5);
        const rise = age ** 1.5 * (1.1 + random() * 1.4);
        const size = 6 - age * 0.8;
        square(
          put,
          [WHITE, CYAN, CYAN, MINT][i % 4],
          MID + x,
          MID + 6 + y - rise,
          Math.round(size),
        );
      }
    },
  },
  drop: {
    frames: 8,
    draw(put, f, random) {
      // 一张牌从数据里翻着面升起来。
      const y = MID + 16 - Math.min(f, 6) * 5;
      const wide = [2, 7, 12, 7, 2, 9, 14, 14][f];
      if (f > 4) star(put, [22, 28, 20][f - 5], 8, 0.7, [CREAM, GOLD], 0.35);
      put(INK, MID - wide / 2 - 2, y - 12, wide + 4, 24);
      put(f === 5 ? WHITE : GOLD, MID - wide / 2, y - 10, wide, 20);
      if (wide > 8) {
        put(CREAM, MID - wide / 2 + 2, y - 8, wide - 4, 9);
        put(ORANGE, MID - wide / 2 + 2, y + 3, wide - 4, 2);
      }
      debris(put, random, f, 7, [WHITE, GOLD, CYAN], 3.4, 4);
    },
  },
  dodge: {
    frames: 6,
    draw(put, f, random) {
      // 残影留在原地，风从身边掠过。
      for (let i = 0; i < 7; i++) {
        const y = MID - 24 + i * 8 + random() * 3;
        const long = (14 + random() * 16) * [0.5, 1, 1, 0.8, 0.5, 0.25][f];
        const x = MID + 26 - f * 11 - random() * 14;
        put(CYAN, x, y, long, 3);
        put(WHITE, x + long * 0.3, y, long * 0.6, 2);
      }
    },
  },
  rage: { frames: 7, draw: (put, f) => surge(put, f, ORANGE, RED) },
  boost: { frames: 7, draw: (put, f) => surge(put, f, CREAM, GOLD) },
  shield: { frames: 6, draw: (put, f) => raise(put, f, 19) },
  brace: { frames: 6, draw: (put, f) => raise(put, f, 21) },
  block: {
    frames: 6,
    draw(put, f, random) {
      if (f < 3) shieldShape(put, [18, 23, 24][f], 1, f ? BLUE : WHITE, f === 0 ? SKY : undefined);
      if (f === 1 || f === 2) glint(put, 23, f * 12 - 16);
      if (f < 3) star(put, [16, 20, 10][f], 4, 0.8, [WHITE]);
      if (f > 0) debris(put, random, f, 10, [WHITE, SKY, BLUE], 5, 6, 0.3);
    },
  },
  precise: {
    frames: 7,
    draw(put, f, random) {
      // 一圈金光，中间亮出一面金盾。
      const inner = [8, 14, 20, 24, 27, 30][f];
      const outer = [16, 30, 32, 32, 32, 32][f];
      if (f < 6)
        for (let i = 0; i < 12; i++) {
          const angle = ((i + 0.5) / 12) * Math.PI * 2;
          for (let r = inner; r < outer; r++)
            square(
              put,
              f < 2 ? WHITE : i % 2 ? GOLD : CREAM,
              MID + Math.cos(angle) * r,
              MID + Math.sin(angle) * r,
              f < 3 ? 3 : 2,
            );
        }
      if (f < 6)
        shieldShape(put, 20, 1, f < 1 ? WHITE : GOLD, f < 1 ? CREAM : f < 2 ? GOLD : undefined);
      if (f > 1 && f < 6) glint(put, 20, f * 10 - 32);
      if (f > 3) debris(put, random, f, 8, [CREAM, GOLD], 3.6, 5);
    },
  },
  energy: {
    frames: 7,
    draw(put, f, random) {
      // 碎光从四周被吸进身体中央，最后亮一下。
      for (let i = 0; i < 12; i++) {
        const angle = ((i + random() * 0.6) / 12) * Math.PI * 2;
        const far = (30 - f * 5) * (0.8 + random() * 0.3);
        if (far < 4) continue;
        const [x, y] = [MID + Math.cos(angle) * far, MID + Math.sin(angle) * far];
        square(put, i % 3 ? PINK : WHITE, x, y, 5 - (f >> 1));
      }
      if (f > 3) star(put, [16, 22, 10][f - 4], 4, 0.8, [WHITE, PINK]);
    },
  },
  heal: {
    frames: 8,
    draw(put, f, random) {
      for (let i = 0; i < 6; i++) {
        const x = MID - 20 + i * 8 + random() * 3;
        const age = f - ((i * 2) % 3);
        const y = MID + 20 - random() * 16 - age * 4.5;
        if (age < 0 || age > 5) continue;
        const arm = age > 4 ? 2 : i % 2 ? 4 : 5;
        for (const [color, rim] of [
          [GREEN, 1],
          [MINT, 0],
        ] as const) {
          if (color === MINT && age > 3.4) continue;
          put(color, x - 1 - rim, y - arm - rim, 3 + rim * 2, arm * 2 + 1 + rim * 2);
          put(color, x - arm - rim, y - 1 - rim, arm * 2 + 1 + rim * 2, 3 + rim * 2);
        }
      }
    },
  },
};

/** 力量涌上来：三列尖角先后上升。 */
function surge(put: Put, f: number, light: string, deep: string) {
  for (const [x, late] of [
    [-15, 1],
    [0, 0],
    [15, 2],
  ]) {
    const age = f - late;
    if (age < 0 || age > 4) continue;
    chevron(put, age < 1 ? WHITE : deep, MID + x, MID + 14 - age * 8, 8);
    chevron(put, age < 3 ? light : deep, MID + x, MID + 22 - age * 8, 8);
  }
}

/** 架起护盾：轮廓从下往上亮起，再扫过一道光。 */
function raise(put: Put, f: number, size: number) {
  shieldShape(put, size, Math.min(1, (f + 1) / 3), f === 2 ? WHITE : f < 5 ? SKY : BLUE);
  if (f > 2) glint(put, size, f * 11 - 48);
}

/** 画出一帧。seed 决定碎片往哪飞、爪痕朝哪边。 */
export function paint(pen: CanvasRenderingContext2D, effect: Effect, frame: number, seed: number) {
  pen.clearRect(0, 0, GRID, GRID);
  let state = (seed * 7919 + 17) % 2147483647;
  const random = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  effect.draw(
    (color, x, y, w = 1, h = 1) => {
      pen.fillStyle = color;
      pen.fillRect(
        Math.round(x),
        Math.round(y),
        Math.max(1, Math.round(w)),
        Math.max(1, Math.round(h)),
      );
    },
    frame,
    random,
  );
}
