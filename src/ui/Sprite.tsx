// 数码兽的立绘：待机动画、统一的大小，以及站在场景里的样子（带脚下的影子）。
import { useSyncExternalStore } from 'react';
import type { CSSProperties, ReactNode, Ref } from 'react';
import sprites from '../game/sprites.json';

const FRAME = 256;
const bank: Record<string, { frames: number; duration: number; pixel: number; box: number[] }> =
  sprites;
const infoOf = (id: string) => bank[id] ?? bank.guilmon;

/** 一个画面像素正好占整数个屏幕像素，放大后才均匀；屏幕密度不够高时允许半个，免得一档差太多。 */
export function crisp(scale: number) {
  const dense = window.devicePixelRatio || 1;
  const step = dense < 3 ? dense * 2 : dense;
  return Math.max(1, Math.floor(scale * step + 0.01)) / step;
}
/**
 * 原画的一个像素画成几个 CSS 像素。所有画面共用，只看手机多大，不看画面里剩多少空位：
 * 同一只数码兽走到哪里都一样大，体型的差别全部来自原画，进化后也就一定比原来大。
 * 例外只有两处：标题上的几只是特写，用 zoom 再放大；进化图要把全部形态排进一屏，另用一个小一些的比例。
 */
function scaleOf(zoom: number) {
  // 进化到最大时也不能把敌人挡住，敌我要有前后之分；最高的首领头顶不能碰到血条。
  const width = Math.min(window.innerWidth, 480) / 290;
  const height = Math.max(window.innerHeight, 480) / 420;
  return crisp(Math.min(width, height) * zoom);
}
const onResize = (notify: () => void) => {
  window.addEventListener('resize', notify);
  return () => window.removeEventListener('resize', notify);
};
export const useScale = (zoom = 1) => useSyncExternalStore(onResize, () => scaleOf(zoom));

/** 立绘实际画面的大小，不含整帧四周的透明边。 */
export function spriteSize(id: string, scale: number) {
  const { pixel, box } = infoOf(id);
  const [left, top, right, bottom] = box;
  return { width: ((right - left) / pixel) * scale, height: ((bottom - top) / pixel) * scale };
}

/** 待机动画：从 public/sprites 的横向序列帧里按帧数循环播放。原画都朝左，flip 让搭档转过来面对敌人。 */
function Sprite({ id, scale, flip }: { id: string; scale: number; flip: boolean }) {
  const { frames, duration, pixel, box } = infoOf(id);
  const [left, top, right, bottom] = box;
  // 只画实际画面：整帧四周的透明边会撑宽页面。
  const style = {
    width: right - left,
    height: bottom - top,
    '--frames': frames,
    '--duration': `${duration}ms`,
    '--from': `${-left}px ${-top}px`,
    '--to': `${-left - FRAME * frames}px ${-top}px`,
    transform: `scale(${scale / pixel})`,
    backgroundImage: `url("${import.meta.env.BASE_URL}sprites/${id}-sheet.png")`,
  } as CSSProperties;
  return (
    <span
      className={`sprite-wrap${flip ? ' is-flipped' : ''}`}
      style={spriteSize(id, scale)}
      aria-hidden="true"
    >
      <span className="sprite" style={style} />
    </span>
  );
}

/** 站在场景里的数码兽。body 指向会做动作的那一层，影子留在原地；children 叠在身上。 */
export function Figure({
  id,
  zoom = 1,
  scale: given,
  flip = false,
  body,
  children,
}: {
  id: string;
  zoom?: number;
  /** 不用共用的比例，只有进化图给。 */
  scale?: number;
  flip?: boolean;
  body?: Ref<HTMLSpanElement>;
  children?: ReactNode;
}) {
  const common = useScale(zoom);
  const scale = given ?? common;
  const { width, height } = spriteSize(id, scale);
  return (
    <span className="tl-figure" style={{ width, height, '--w': `${width}px` } as CSSProperties}>
      <span ref={body}>
        <Sprite key={id} id={id} scale={scale} flip={flip} />
      </span>
      {children}
    </span>
  );
}
