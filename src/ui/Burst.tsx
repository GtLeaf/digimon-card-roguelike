// 打击效果的画布：盖在立绘上播一遍就空了，不影响布局与点按。
import { useEffect, useRef } from 'react';
import type { Cue } from './cues';
import { EFFECTS, FRAME_MS, GRID, paint } from './effects';

export function Burst({
  cue,
  seed,
  width,
  height,
}: {
  cue: Cue;
  seed: number;
  /** 立绘实际画面的大小；效果盖住身体，脚底与立绘对齐。 */
  width: number;
  height: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const effect = EFFECTS[cue];
  useEffect(() => {
    const pen = canvas.current?.getContext('2d');
    if (!pen || !effect) return;
    const start = performance.now();
    let drawn = -1;
    let request = 0;
    const draw = () => {
      const frame = Math.floor((performance.now() - start) / FRAME_MS);
      if (frame >= effect.frames) return pen.clearRect(0, 0, GRID, GRID);
      if (frame !== drawn) paint(pen, effect, (drawn = frame), seed);
      request = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(request);
  }, [effect, seed]);
  if (!effect) return null;
  // 每格按半个像素取整，和立绘的像素差不多大。
  const pixel = Math.min(3.5, Math.max(1.5, Math.round((Math.max(width, height) / 60) * 2) / 2));
  const size = GRID * pixel;
  return (
    <canvas
      ref={canvas}
      className="tl-burst"
      aria-hidden="true"
      width={GRID}
      height={GRID}
      style={{ width: size, height: size, bottom: (height - size) / 2, marginLeft: -size / 2 }}
    />
  );
}
