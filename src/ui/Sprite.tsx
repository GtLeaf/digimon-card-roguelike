import type { CSSProperties } from 'react';
import sprites from '../game/sprites.json';

const FRAME = 256;
const bank: Record<string, { frames: number; duration: number; box: number[] }> = sprites;

/**
 * 数码兽待机动画：从 public/sprites 的横向序列帧里按帧数循环播放。
 * 按实际画面缩放到 size 见方，脚底对齐；zoom 限制放大倍数，让小体型的看起来仍然较小。
 */
export function Sprite({ id, size, zoom = 1.3 }: { id: string; size: number; zoom?: number }) {
  const s = bank[id] ?? bank.guilmon;
  const [left, top, right, bottom] = s.box;
  const width = right - left;
  const height = bottom - top;
  const scale = Math.min(size / width, size / height, zoom);
  // 只画实际画面：整帧四周的透明边会撑宽页面。
  const style = {
    width,
    height,
    '--frames': s.frames,
    '--duration': `${s.duration}ms`,
    '--from': `${-left}px ${-top}px`,
    '--to': `${-left - FRAME * s.frames}px ${-top}px`,
    transform: `translate(${(size - width * scale) / 2}px, ${size - height * scale}px) scale(${scale})`,
    backgroundImage: `url("${import.meta.env.BASE_URL}sprites/${id}-sheet.png")`,
  } as CSSProperties;
  return (
    <span className="sprite-wrap" style={{ width: size, height: size }} aria-hidden="true">
      <span className="sprite" style={style} />
    </span>
  );
}
