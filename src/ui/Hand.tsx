// 手牌与敌人牌：点一下预览、再点一下打出；也可以按住往上拖，拖到敌人身上或时间轴的某一格松手。
import type { CSSProperties } from 'react';
import { cardFace, ROUND_TICKS } from '../game/battle';
import { cardDef, isUpgraded } from '../game/content';
import type { Battle, Card as HandCard } from '../game/types';
import { Card, LootArt, Pips } from './Card';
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
  hints,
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
  hints: Map<number, string>;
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
              dim={kept ? !stays : b.cursor + time > ROUND_TICKS}
              tag={kept ? (stays ? '留下' : undefined) : hints.get(uid)}
              foot={ready && selected === uid && !offset ? '打出' : undefined}
              {...bind(uid)}
            />
          </span>
        );
      })}
      {!cards.length && <p>手牌已打完</p>}
    </section>
  );
}

/** 带着的敌人牌：不占手牌，另放在进化和结束回合之间，每场用一次。 */
export function LootSlot({
  battle: b,
  card: { uid, id },
  evolved,
  selected,
  ready,
  disabled,
  hint,
  ...drag
}: DragHandlers & {
  battle: Battle;
  card: HandCard;
  evolved: boolean;
  selected: boolean;
  /** 选中后现在能打出。 */
  ready: boolean;
  /** 已经用掉，或现在不能出牌。 */
  disabled: boolean;
  hint?: string;
}) {
  const { offsetOf, bind } = useDrag(drag, disabled);
  const def = cardDef(id);
  const time = Math.max(0, cardFace(id, evolved).time - b.haste);
  const used = !b.hand.some((card) => card.uid === uid);
  const offset = offsetOf(uid);
  const label = selected && ready ? '打出' : hint;
  return (
    <span
      data-uid={uid}
      className={`tl-loot${selected ? ' is-selected' : ''}${offset ? ' is-dragging' : ''}`}
      style={shifted(offset)}
    >
      <button
        type="button"
        className={`tl-card is-${def.kind} is-loot${selected ? ' is-selected' : ''}${used || b.cursor + time > ROUND_TICKS ? ' is-dim' : ''}`}
        aria-label={`敌人牌 ${def.name}${used ? '，已用过' : ''}`}
        aria-pressed={selected}
        disabled={disabled}
        {...bind(uid)}
      >
        <span className="tl-card-art">
          <LootArt id={id} />
          {!used && <Pips time={time} />}
          {isUpgraded(id) && <Icon name="star" label="已升级" />}
        </span>
      </button>
      {label && !used && !offset && <em className="tl-card-tag">{label}</em>}
    </span>
  );
}
