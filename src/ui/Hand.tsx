// 手牌：点一下预览、再点一下打出；也可以按住往上拖，拖到敌人身上或时间轴的某一格松手。
import { useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { cardFace, ROUND_TICKS } from '../game/battle';
import type { Battle, Card as HandCard } from '../game/types';
import { Card } from './Card';
import { Icon } from './icons';
import { summarize } from './view';

/** 手指移动超过这个距离才算拖动，避免点按时的抖动。 */
const DRAG_START = 10;
/** 拖离原位这么高才算打出，放低一点就是反悔。 */
const DRAG_PLAY = 56;

export interface Aim {
  target: number | null;
  tick: number | null;
}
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

export function Hand({
  battle: b,
  cards,
  evolved,
  selected,
  kept,
  hints,
  tip,
  onTap,
  onDrag,
  onDrop,
}: {
  battle: Battle;
  cards: HandCard[];
  evolved: boolean;
  selected: number | null;
  /** 正在挑要留下的牌时，为已选中留下的编号；否则为 null。 */
  kept: number[] | null;
  hints: Map<number, string>;
  /** 新手指引指着的牌。 */
  tip?: number;
  onTap: (uid: number) => void;
  /** 拖动时手指下面的敌人与时刻。 */
  onDrag: (uid: number, aim: Aim) => void;
  onDrop: (uid: number, aim: Aim, play: boolean) => void;
}) {
  const press = useRef<{ uid: number; x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [offset, setOffset] = useState<{ uid: number; x: number; y: number } | null>(null);

  const down = (event: PointerEvent, uid: number) => {
    dragged.current = false;
    if (kept || event.button !== 0) return;
    press.current = { uid, x: event.clientX, y: event.clientY, moved: false };
  };
  const move = (event: PointerEvent) => {
    const start = press.current;
    if (!start) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (!start.moved) {
      if (Math.hypot(x, y) < DRAG_START) return;
      start.moved = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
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

  return (
    <section
      className={`tl-hand${kept ? ' is-keeping' : ''}${cards.length > 5 ? ' is-crowded' : ''}`}
      aria-label="手牌"
      style={{ '--n': Math.max(2, cards.length) } as CSSProperties}
    >
      {cards.map((card, index) => {
        const face = cardFace(card.id, evolved);
        const time = Math.max(0, face.time - b.haste);
        const moving = offset?.uid === card.uid ? offset : null;
        const stays = kept?.includes(card.uid);
        return (
          <span
            key={card.uid}
            data-uid={card.uid}
            className={`tl-slot${selected === card.uid ? ' is-selected' : ''}${moving ? ' is-dragging' : ''}${stays ? ' is-kept' : ''}`}
            style={
              {
                '--i': index,
                ...(moving && { transform: `translate(${moving.x}px, ${moving.y}px)` }),
              } as CSSProperties
            }
          >
            {tip === card.uid && (
              <span className="tl-tip">
                <Icon name="down" size={18} />
              </span>
            )}
            <Card
              id={card.id}
              evolved={evolved}
              face={face}
              time={time}
              parts={summarize(face, b)}
              selected={selected === card.uid}
              dim={kept ? !stays : b.cursor + time > ROUND_TICKS}
              tag={kept ? (stays ? '留下' : undefined) : hints.get(card.uid)}
              onPointerDown={(event) => down(event, card.uid)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={(event) => up(event, true)}
              onClick={() => {
                if (dragged.current) dragged.current = false;
                else onTap(card.uid);
              }}
            />
          </span>
        );
      })}
      {!cards.length && <p>手牌已打完</p>}
    </section>
  );
}
