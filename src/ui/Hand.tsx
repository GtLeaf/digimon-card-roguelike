// 手牌：点一下预览、再点一下打出；也可以按住往上拖，拖到敌人身上或时间轴的某一格松手。
import type { CSSProperties } from 'react';
import { barred, cardFace, ROUND_TICKS } from '../game/battle';
import type { Battle, Card as HandCard } from '../game/types';
import { Card } from './Card';
import { Icon } from './icons';
import { useDrag } from './useDrag';
import type { DragHandlers } from './useDrag';
import { summarize } from './view';

const shifted = (offset: { x: number; y: number } | null): CSSProperties =>
  offset ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : {};

export function Hand({
  battle: b,
  cards,
  evolved,
  selected,
  ready,
  kept,
  hint,
  tip,
  ...drag
}: DragHandlers & {
  battle: Battle;
  cards: HandCard[];
  evolved: boolean;
  selected: number | null;
  /** 选中的那张现在能打出。 */
  ready: boolean;
  /** 正在挑要留下的牌时，为已选中留下的编号；否则为 null。 */
  kept: number[] | null;
  /** 选中的那张打出去会怎样。 */
  hint?: string;
  /** 新手指引指着的牌。 */
  tip?: number;
}) {
  const { offsetOf, bind } = useDrag(drag, !!kept);
  return (
    <section
      className={`tl-hand${kept ? ' is-keeping' : ''}${cards.length > 5 ? ' is-crowded' : ''}`}
      aria-label="手牌"
      style={{ '--n': Math.max(2, cards.length) } as CSSProperties}
    >
      {cards.map(({ uid, id }, index) => {
        const face = cardFace(id, evolved);
        const time = Math.max(0, face.time - b.haste);
        const offset = offsetOf(uid);
        const stays = kept?.includes(uid);
        return (
          <span
            key={uid}
            data-uid={uid}
            className={`tl-slot${selected === uid ? ' is-selected' : ''}${offset ? ' is-dragging' : ''}${stays ? ' is-kept' : ''}`}
            style={{ '--i': index, ...shifted(offset) } as CSSProperties}
          >
            {tip === uid && (
              <span className="tl-tip">
                <Icon name="down" size={18} />
              </span>
            )}
            <Card
              id={id}
              evolved={evolved}
              face={face}
              time={time}
              parts={summarize(face, b)}
              selected={selected === uid}
              dim={
                kept ? !stays : b.cursor + time > ROUND_TICKS || !!barred(b, uid, b.cursor + time)
              }
              tag={kept ? (stays ? '留下' : undefined) : selected === uid ? hint : undefined}
              foot={ready && selected === uid && !offset ? '打出' : undefined}
              {...bind(uid)}
            />
            {b.locked === uid && !kept && (
              <span className="tl-glare">
                <Icon name="eye" size={36} label="被红瞳定住" />
              </span>
            )}
          </span>
        );
      })}
      {!cards.length && <p>手牌已打完</p>}
    </section>
  );
}
