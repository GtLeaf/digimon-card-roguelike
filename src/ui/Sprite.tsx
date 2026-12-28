import type { CSSProperties } from 'react';
import sprites from '../game/sprites.json';

const FRAME = 256;
const bank: Record<string, { frames: number; duration: number; box: number[] }> = sprites;

/** 缩放到 size 见方以内时的倍数与实际画面大小。 */
export function fitSprite(id: string, size: number, zoom: number) {
  const s = bank[id] ?? bank.guilmon;
  const [left, top, right, bottom] = s.box;
  const width = right - left;
  const height = bottom - top;
  // 让一个画面像素正好占整数个屏幕像素，放大后才均匀；屏幕密度不够高时允许半个，免得大小差太多。
  const dense = window.devicePixelRatio || 1;
  const step = dense < 3 ? dense * 2 : dense;
  const fit = Math.min(size / width, size / height, zoom) * step;
  // 两档里取比例更接近的一档，最多比画框大四分之一。
  const smaller = Math.max(1, Math.floor(fit));
  const larger = Math.ceil(fit);
  const grow = larger / fit;
  const scale = (grow <= Math.min(1.25, fit / smaller) ? larger : smaller) / step;
  return { scale, width: width * scale, height: height * scale };
}

/**
 * 数码兽待机动画：从 public/sprites 的横向序列帧里按帧数循环播放。
 * 按实际画面缩放到 size 见方，脚底对齐；zoom 限制放大倍数，让小体型的看起来仍然较小。
 * 立绘原本都朝左，flip 让搭档转过来面对敌人。
 */
export function Sprite({
  id,
  size,
  zoom = 1.3,
  flip = false,
}: {
  id: string;
  size: number;
  zoom?: number;
  flip?: boolean;
}) {
  const s = bank[id] ?? bank.guilmon;
  const [left, top, right, bottom] = s.box;
  const { scale, width, height } = fitSprite(id, size, zoom);
  // 只画实际画面：整帧四周的透明边会撑宽页面。
  const style = {
    width: right - left,
    height: bottom - top,
    '--frames': s.frames,
    '--duration': `${s.duration}ms`,
    '--from': `${-left}px ${-top}px`,
    '--to': `${-left - FRAME * s.frames}px ${-top}px`,
    transform: `translate(${(size - width) / 2}px, ${size - height}px) scale(${scale})`,
    backgroundImage: `url("${import.meta.env.BASE_URL}sprites/${id}-sheet.png")`,
  } as CSSProperties;
  return (
    <span
      className={`sprite-wrap${flip ? ' is-flipped' : ''}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="sprite" style={style} />
    </span>
  );
}
