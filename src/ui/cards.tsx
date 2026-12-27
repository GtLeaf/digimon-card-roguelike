// 卡牌的两种样子：手牌与卡池里的竖版小卡只有图标和数字，列表里的横版卡带一句说明。
import {
  ChevronsRight,
  ChevronsUp,
  Diamond,
  Flame,
  Hammer,
  Heart,
  HeartCrack,
  Shield,
  Sparkles,
  Sword,
  Swords,
  Timer,
} from 'lucide-react';
import { cardFace } from '../game/battle';
import { cardDef } from '../game/content';
import type { Effect } from '../game/types';
import { effectText, evolvedText, summarize } from './view';
import type { Part, PartIcon } from './view';

const PART_ICONS: Record<PartIcon, typeof Sword> = {
  damage: Sword,
  shield: Shield,
  burn: Flame,
  impact: Hammer,
  boost: ChevronsUp,
  bond: Sparkles,
  seal: Diamond,
  delay: ChevronsRight,
  haste: Timer,
  heal: Heart,
  counter: Swords,
  cost: HeartCrack,
};

function Parts({ parts }: { parts: Part[] }) {
  return (
    <span className="tl-parts">
      {parts.map((part, index) => {
        const Icon = PART_ICONS[part.icon];
        return (
          <span key={index} className={`tl-part tl-part-${part.icon}`}>
            <Icon size={11} aria-hidden="true" />
            {part.text}
          </span>
        );
      })}
    </span>
  );
}

/** 竖版小卡。evolved 为真时显示进化面，切换时翻一下。 */
export function MiniCard({
  id,
  evolved = false,
  face = cardFace(id, evolved),
  time = face.time,
  parts = summarize(face),
  selected = false,
  dim = false,
  tag,
  index = 0,
  onClick,
}: {
  id: string;
  evolved?: boolean;
  face?: Effect & { time: number };
  /** 实际耗时，默认为牌面耗时。 */
  time?: number;
  parts?: Part[];
  selected?: boolean;
  dim?: boolean;
  /** 右上角的短标签。 */
  tag?: string;
  /** 在这一排里的位置，用来错开翻面动画。 */
  index?: number;
  onClick: () => void;
}) {
  const def = cardDef(id);
  return (
    <button
      type="button"
      className={`tl-card tl-card-${def.kind}${evolved ? ' is-evolved' : ''}${selected ? ' is-selected' : ''}${dim ? ' is-slow' : ''}`}
      aria-pressed={selected}
      onClick={onClick}
    >
      <span
        key={evolved ? 'evolved' : 'base'}
        className="tl-card-face"
        style={{ animationDelay: `${index * 45}ms` }}
      >
        <span className="tl-card-time" aria-label={`耗时 ${time}`}>
          {time}
        </span>
        <strong>{def.name}</strong>
        <Parts parts={parts} />
      </span>
      {tag && <em>{tag}</em>}
    </button>
  );
}

/** 横版卡：名称、基础面说明，以及进化面不同的地方。 */
export function CardTile({
  id,
  count = 1,
  label,
  onPick,
}: {
  id: string;
  count?: number;
  label?: string;
  onPick?: () => void;
}) {
  const def = cardDef(id);
  const body = (
    <>
      <span className="tl-card-time" aria-label={`耗时 ${def.time}`}>
        {def.time}
      </span>
      <span className="tl-tile-main">
        <strong>
          {def.name}
          {count > 1 && <i>×{count}</i>}
        </strong>
        <small>{effectText(def, def.exhaust)}</small>
        <small className="tl-tile-evo">
          <Sparkles size={11} aria-label="进化" />
          {evolvedText(id)}
        </small>
      </span>
      {label && <em>{label}</em>}
    </>
  );
  const className = `tl-tile tl-card-${def.kind}`;
  return onPick ? (
    <button type="button" className={className} onClick={onPick}>
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** 牌组列表，同名牌合成一行。show 可以把每行换成另一张牌来显示（例如升级后的样子）。 */
export function DeckList({
  deck,
  label,
  onPick,
  show = (id) => id,
}: {
  deck: string[];
  label?: string;
  onPick?: (id: string) => void;
  show?: (id: string) => string;
}) {
  const counts = new Map<string, number>();
  for (const id of deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  return (
    <div className="tl-tiles">
      {[...counts].map(([id, count]) => (
        <CardTile
          key={id}
          id={show(id)}
          count={count}
          label={label}
          onPick={onPick && (() => onPick(id))}
        />
      ))}
    </div>
  );
}
