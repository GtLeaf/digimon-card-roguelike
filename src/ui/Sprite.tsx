import type { CSSProperties } from 'react';
import sprites from '../game/sprites.json';

const bank: Record<string, { frames: number; duration: number }> = sprites;

/** 数码兽待机动画：从 public/sprites 的横向序列帧里按帧数循环播放。 */
export function Sprite({
  id,
  size = 200,
  className = '',
}: {
  id: string;
  size?: number;
  className?: string;
}) {
  const s = bank[id] ?? bank.guilmon;
  const style = {
    width: size,
    height: size,
    '--frames': s.frames,
    '--duration': `${s.duration}ms`,
    '--sheet-end': `${-256 * s.frames}px`,
    '--sprite-scale': size / 256,
    backgroundImage: `url("${import.meta.env.BASE_URL}sprites/${id}-sheet.png")`,
  } as CSSProperties;
  return (
    <span
      className={`sprite-wrap ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="sprite" style={style} />
    </span>
  );
}
