// 卡牌：竖版卡面（手牌、奖励、牌组共用，靠 size 区分大小）与两面效果的文字说明。
// 卡面上是谁在用这张牌：自己的牌画搭档现在的形态，只有敌人牌画别的数码兽。
import { createContext, useContext } from 'react';
import type { ComponentProps } from 'react';
import art from '../game/card-art.json';
import { cardFace } from '../game/battle';
import { baseId, cardDef, isUpgraded } from '../game/content';
import type { Effect } from '../game/types';
import { Icon } from './icons';
import type { IconName } from './icons';
import { effectText, evolvedText, summarize } from './view';
import type { Part, PartIcon } from './view';

const PART_ICONS: Record<PartIcon, IconName> = {
  damage: 'sword',
  shield: 'shield',
  burn: 'flame',
  impact: 'hammer',
  boost: 'up',
  bond: 'spark',
  seal: 'seal',
  delay: 'delay',
  haste: 'time',
  heal: 'heal',
  counter: 'counter',
  dodge: 'ghost',
  cost: 'cost',
};

/** 卡面上的搭档：平时与进化后各是哪种形态。 */
export const Forms = createContext<[base: string, evolved: string]>(['guilmon', 'growlmon']);

/** 图集：招式图案、出招的数码兽、头像各占一片。 */
const SHEET = new URL(`${import.meta.env.BASE_URL}cards.webp`, document.baseURI).href;
/** 从图集里取一格。 */
function Cut({ kind, id, scale }: { kind: keyof typeof art; id: string; scale?: number }) {
  const { w, h, top, cols, ids } = art[kind];
  const index = ids.indexOf(id);
  return (
    <i
      className={`is-${kind}`}
      style={{
        width: w,
        height: h,
        backgroundImage: `url("${SHEET}")`,
        backgroundPosition: `${-(index % cols) * w}px ${-top - Math.floor(index / cols) * h}px`,
        ...(scale && { transform: `translateX(-50%) scale(${scale})` }),
      }}
    />
  );
}

/** 提前取回图集，进入战斗时卡面不会空一下。 */
export const preloadCards = () => {
  new Image().src = SHEET;
};

/** 数码兽的头像，用在时间轴、路线图与进化条件上。 */
export function Head({ id, size = 28 }: { id: string; size?: number }) {
  return (
    <span className="tl-head" style={{ width: size, height: size }} aria-hidden="true">
      <Cut kind="head" id={id} scale={size / 28} />
    </span>
  );
}
/** 卡面的画：右上是出招的数码兽，左下是招式。 */
export function CardArt({ id, evolved = false }: { id: string; evolved?: boolean }) {
  const forms = useContext(Forms);
  return (
    <>
      <Cut kind="figure" id={cardDef(id).from ?? forms[evolved ? 1 : 0]} />
      <Cut kind="motif" id={baseId(id)} />
    </>
  );
}

/** 耗时：几格就画几块，和时间轴上占的格子是同一个样子；不耗时的牌画闪电。 */
export function Pips({ time, label = `耗时 ${time}` }: { time: number; label?: string }) {
  return (
    <span className="tl-pips" role="img" aria-label={label}>
      {time ? Array.from({ length: time }, (_, i) => <i key={i} />) : <Icon name="bolt" />}
    </span>
  );
}

function PartLabel({ part, size = 12 }: { part: Part; size?: number }) {
  return (
    <span className={`tl-part is-${part.icon}`}>
      <Icon name={PART_ICONS[part.icon]} size={size} />
      <span>
        {part.pre && <small>{part.pre}</small>}
        <b>{part.value}</b>
        {part.post && <small>{part.post}</small>}
      </span>
    </span>
  );
}

/** 最能代表这张牌的一项放大显示：防御牌是护盾，技能牌是护盾以外的效果。 */
function splitParts(kind: string, parts: Part[]) {
  const main =
    (kind === 'guard'
      ? parts.find((part) => part.icon === 'shield')
      : kind === 'skill'
        ? parts.find((part) => part.icon !== 'shield')
        : undefined) ?? parts[0];
  return { main, rest: parts.filter((part) => part !== main) };
}

/** 放大的一项占几个半角字宽。太长时缩小一档，免得顶出卡面；牌叠得多时更早缩小。 */
function widthClass(part: Part) {
  const width = [...part.text].reduce((total, char) => total + (char > '\u00ff' ? 2 : 1), 0);
  return width > 4 ? ' is-long' : width > 3 ? ' is-wide' : '';
}

export interface CardProps extends Omit<ComponentProps<'button'>, 'id'> {
  id: string;
  evolved?: boolean;
  face?: Effect & { time: number };
  /** 实际耗时，默认为牌面耗时。 */
  time?: number;
  parts?: Part[];
  size?: 's' | 'm' | 'l';
  selected?: boolean;
  /** 现在打不出或不会留下的牌变暗。 */
  dim?: boolean;
  /** 卡面下沿的短标签。 */
  tag?: string;
  count?: number;
}

/** 竖版卡面。evolved 切换时翻一下；没有 onClick 时只是展示。 */
export function Card({
  id,
  evolved = false,
  face = cardFace(id, evolved),
  time = face.time,
  parts = summarize(face),
  size = 'm',
  selected = false,
  dim = false,
  tag,
  count = 1,
  className = '',
  ...rest
}: CardProps) {
  const def = cardDef(id);
  const { main, rest: more } = splitParts(def.kind, parts);
  return (
    <button
      type="button"
      className={`tl-card is-${size} is-${def.kind}${def.from ? ' is-loot' : ''}${evolved ? ' is-evolved' : ''}${selected ? ' is-selected' : ''}${dim ? ' is-dim' : ''} ${className}`}
      aria-pressed={selected}
      {...rest}
    >
      <span key={evolved ? 'evolved' : 'base'} className="tl-card-face">
        <span className="tl-card-art">
          <CardArt id={id} evolved={evolved} />
          <Pips time={time} />
          {isUpgraded(id) && <Icon name="star" label="已升级" />}
        </span>
        <strong>{def.name.replace('＋', '')}</strong>
        <span className={`tl-card-main${widthClass(main)}`}>
          <PartLabel part={main} size={16} />
        </span>
        {more.length > 0 && (
          <span className="tl-card-more">
            {more.map((part, i) => (
              <PartLabel key={i} part={part} />
            ))}
          </span>
        )}
      </span>
      {count > 1 && <em className="tl-card-count">×{count}</em>}
      {tag && <em className="tl-card-tag">{tag}</em>}
    </button>
  );
}

/** 一张牌两面的文字说明。 */
export function CardText({ id }: { id: string }) {
  const def = cardDef(id);
  return (
    <div className="tl-card-text">
      <strong>
        {def.name} <Pips time={def.time} />
      </strong>
      <p>{effectText(def, def.exhaust)}</p>
      <p className="is-evolved">
        <Icon name="spark" label="进化后" /> {evolvedText(id)}
      </p>
    </div>
  );
}

/** 牌组：同名牌合成一张并标数量。show 可以把每张换成另一张来显示（例如升级后的样子）。 */
export function DeckGrid({
  deck,
  selected,
  tag,
  onPick,
  show = (id) => id,
}: {
  deck: string[];
  selected?: string | null;
  /** 选中的那张上写的短标签。 */
  tag?: string;
  onPick: (id: string) => void;
  show?: (id: string) => string;
}) {
  const counts = new Map<string, number>();
  for (const id of deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  return (
    <div className="tl-grid">
      {[...counts].map(([id, count]) => (
        <Card
          key={id}
          id={show(id)}
          size="s"
          count={count}
          selected={id === selected}
          tag={id === selected ? tag : undefined}
          onClick={() => onPick(id)}
        />
      ))}
    </div>
  );
}
