// 点按与拖动：手牌和敌人牌共用。点一下是选中，按住往上拖、松手就打出。
import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';

/** 手指移动超过这个距离才算拖动，避免点按时的抖动。 */
const DRAG_START = 10;
/** 拖离原位这么高才算打出，放低一点就是反悔。 */
const DRAG_PLAY = 56;

export interface Aim {
  target: number | null;
  tick: number | null;
}
/** 手指下面是哪个敌人、时间轴的哪一格。 */
function aimAt(x: number, y: number): Aim {
  const found = (name: 'foe' | 'tick') => {
    const value = document
      .elementsFromPoint(x, y)
      .map((element) => element.closest<HTMLElement>(`[data-${name}]`)?.dataset[name])
      .find((data) => data !== undefined);
    return value === undefined ? null : Number(value);
  };
  return { target: found('foe'), tick: found('tick') };
}

export interface DragHandlers {
  onTap: (uid: number) => void;
  /** 拖动时手指下面的敌人与时刻。 */
  onDrag: (uid: number, aim: Aim) => void;
  onDrop: (uid: number, aim: Aim, play: boolean) => void;
}

/** fixed 为 true 时只能点、不能拖。 */
export function useDrag({ onTap, onDrag, onDrop }: DragHandlers, fixed: boolean) {
  const press = useRef<{ uid: number; x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [offset, setOffset] = useState<{ uid: number; x: number; y: number } | null>(null);

  const move = (event: PointerEvent) => {
    const start = press.current;
    if (!start) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (!start.moved) {
      if (Math.hypot(x, y) < DRAG_START) return;
      start.moved = true;
      dragged.current = true;
    }
    setOffset({ uid: start.uid, x, y });
    onDrag(start.uid, aimAt(event.clientX, event.clientY));
  };
  const up = (event: PointerEvent, cancelled = false) => {
    const start = press.current;
    press.current = null;
    setOffset(null);
    if (!start?.moved) return;
    const play = !cancelled && start.y - event.clientY > DRAG_PLAY;
    onDrop(start.uid, aimAt(event.clientX, event.clientY), play);
  };
  return {
    /** 正在拖的牌离开原位多远。 */
    offsetOf: (uid: number) => (offset?.uid === uid ? offset : null),
    bind: (uid: number) => ({
      onPointerDown: (event: PointerEvent) => {
        dragged.current = false;
        if (fixed || event.button !== 0) return;
        // 手指按住后一直算在这张牌上；鼠标没有这个默认，快速一甩就会跑出小小的牌面。
        event.currentTarget.setPointerCapture(event.pointerId);
        press.current = { uid, x: event.clientX, y: event.clientY, moved: false };
      },
      onPointerMove: move,
      onPointerUp: (event: PointerEvent) => up(event),
      onPointerCancel: (event: PointerEvent) => up(event, true),
      onClick: () => {
        if (dragged.current) dragged.current = false;
        else onTap(uid);
      },
    }),
  };
}
