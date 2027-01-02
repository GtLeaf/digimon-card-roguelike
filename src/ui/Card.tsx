// 卡牌：竖版卡面（手牌、奖励、牌组、图鉴共用，靠 size 区分大小）与两面效果的文字说明。
// 平常的牌只画招式；特殊牌只画自己的数码兽；敌人牌画招式和它是谁的。
import { createContext, useContext } from 'react';
import type { ComponentProps } from 'react';
import art from '../game/card-art.json';
import { cardFace } from '../game/battle';
import { baseId, cardDef, isUpgraded, PLUS } from '../game/content';
import type { Effect, PartnerId, RouteId } from '../game/types';
import { Icon } from './icons';
import type { IconName } from './icons';
import { comparedParts, comparedText, effectText, evolvedText, summarize, wearerOf } from './view';
import type { Part, PartIcon } from './view';
import { AND, t } from '../lang';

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
  bite: 'bite',
  counter: 'counter',
  dodge: 'ghost',
  charge: 'charge',
  steal: 'deck',
  cost: 'cost',
};

/** 图集：招式图案、敌人牌上的敌人、特殊牌上的数码兽、头像、满幅的画各占一片。 */
const SHEET = new URL(`${import.meta.env.BASE_URL}cards.webp`, document.baseURI).href;
/** 从图集里取一格。 */
function Cut({ kind, id, scale }: { kind: keyof typeof art; id: string; scale?: number }) {
  const { w, h, top, cols, ids } = art[kind];
  const index = ids.indexOf(id);
  // 半身像和满幅的画随画框缩放，宽度由样式给。
  const fit = kind === 'bust' || kind === 'scene';
  const x = -(index % cols) * w;
  const y = -top - Math.floor(index / cols) * h;
  return (
    <i
      className={`is-${kind}`}
      style={{
        width: fit ? 'var(--fit)' : w,
        height: fit ? 'auto' : h,
        aspectRatio: fit ? `${w} / ${h}` : undefined,
        backgroundImage: `url("${SHEET}")`,
        backgroundSize: fit ? `${(art[kind].sheetWidth / w) * 100}% auto` : undefined,
        backgroundPosition: fit
          ? `calc(var(--fit) * ${x / w}) calc(var(--fit) * ${y / w})`
          : `${x}px ${y}px`,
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
/** 眼下是谁在看牌：特殊牌上画的是他的数码兽。翻看别的路线时，由那一页另给一份。 */
export const Wearer = createContext<{
  partner: PartnerId;
  route: RouteId | null;
  found: string[];
}>({ partner: 'guilmon', route: null, found: [] });

/** 卡面的画，底色由样式按种类给。平常是正中一幅招式，换过画法的后面另有底景，有几张整幅都是画；特殊牌和同伴是数码兽；敌人牌的右上另有出招的敌人。 */
function CardArt({ id, unmet }: { id: string; unmet: boolean }) {
  const wearer = useContext(Wearer);
  const { from, base, guest } = cardDef(id);
  if (guest) return <Cut kind="portrait" id={guest} />;
  if (base) return <Cut kind="portrait" id={wearerOf(id, wearer)} />;
  const skill = baseId(id);
  if (art.bust.ids.includes(skill)) return <Cut kind="bust" id={skill} />;
  // 没见过的牌只露影子，满幅的画没有轮廓，仍用图案的。
  const scene = !unmet && art.scene.ids.includes(skill);
  return (
    <>
      {from && <Cut kind="figure" id={from} />}
      {scene && <Cut kind="scene" id={skill} />}
      {!(scene && art.scene.full.includes(skill)) && <Cut kind="motif" id={skill} />}
    </>
  );
}

/** 耗时：几格就画几块，和时间轴上占的格子是同一个样子；不耗时的牌画闪电。 */
export function Pips({
  time,
  label = t(`耗时 ${time}`, `Time ${time}`),
}: {
  time: number;
  label?: string;
}) {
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
        {part.was && <s>{part.was}</s>}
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
/** 小牌只放得下一项：要比较升级时，放变了的那一项。 */
const changedPart = (parts: Part[], main: Part) =>
  main.was ? main : (parts.find((part) => part.was) ?? main);

/** 放大的一项占几个半角字宽。太长时缩小一档，免得顶出卡面；牌叠得多时更早缩小。 */
function widthClass(part: Part, size: string) {
  // 比较升级时，小牌上只写两个数字。
  const now = part.was && size === 's' ? part.value : part.text;
  const text = part.was ? `${part.was} ${now}` : now;
  const width = [...text].reduce((total, char) => total + (char > '\u00ff' ? 2 : 1), 0);
  return width > 4 ? ' is-long' : width > 3 ? ' is-wide' : '';
}

export interface CardProps extends Omit<ComponentProps<'button'>, 'id'> {
  id: string;
  evolved?: boolean;
  face?: Effect & { time: number };
  /** 实际耗时，默认为牌面耗时。 */
  time?: number;
  parts?: Part[];
  /** 正要从这一张升级过来：变了的数字旁边写上原来的。 */
  from?: string;
  /** 最后两种只用在图鉴：tile 只有图案和名字，xl 是点开的一张。 */
  size?: 's' | 'm' | 'l' | 'tile' | 'xl';
  selected?: boolean;
  /** 现在打不出或不会留下的牌变暗。 */
  dim?: boolean;
  /** 卡面上沿的短标签。 */
  tag?: string;
  /** 卡面下沿写再点一次会怎样。 */
  foot?: string;
  count?: number;
  /** 还没见过的牌：只露出影子，也不说是哪一张。 */
  unmet?: boolean;
}

/** 竖版卡面。evolved 切换时翻一下；没有 onClick 时只是展示。 */
export function Card({
  id,
  evolved = false,
  face = cardFace(id, evolved),
  time = face.time,
  from,
  parts = from ? comparedParts(cardFace(from, evolved), face) : summarize(face),
  size = 'm',
  selected = false,
  dim = false,
  tag,
  foot,
  count = 1,
  unmet = false,
  className = '',
  ...rest
}: CardProps) {
  const def = cardDef(id);
  const split = splitParts(def.kind, parts);
  const main = size === 's' ? changedPart(parts, split.main) : split.main;
  const more = split.rest;
  const bare = unmet || size === 'tile';
  return (
    <button
      type="button"
      className={`tl-card is-${size} is-${def.kind}${def.from ? ' is-loot' : def.base || def.guest ? ' is-special' : ''}${unmet ? ' is-unmet' : ''}${evolved ? ' is-evolved' : ''}${selected ? ' is-selected' : ''}${dim ? ' is-dim' : ''} ${className}`}
      aria-pressed={selected}
      {...rest}
    >
      <span key={evolved ? 'evolved' : 'base'} className="tl-card-face">
        <span className="tl-card-art">
          <CardArt id={id} unmet={unmet} />
          {!bare && <Pips time={time} />}
          {!bare && isUpgraded(id) && <Icon name="star" label={t('已升级', 'Upgraded')} />}
        </span>
        <strong className={def.name.length > 8 ? 'is-tight' : undefined}>
          {unmet ? t('？？？', '???') : def.name.replace(PLUS, '')}
        </strong>
        {!bare && (
          <span className={`tl-card-main${widthClass(main, size)}`}>
            <PartLabel part={main} size={16} />
          </span>
        )}
        {!bare && more.length > 0 && (
          <span className="tl-card-more">
            {more.map((part, i) => (
              <PartLabel key={i} part={part} />
            ))}
          </span>
        )}
      </span>
      {count > 1 && <em className="tl-card-count">×{count}</em>}
      {tag && <em className="tl-card-tag">{tag}</em>}
      {foot && <em className="tl-card-tag is-foot">{foot}</em>}
    </button>
  );
}

/** 几张牌的名字连成一句。 */
export const cardNames = (ids: string[]) => ids.map((id) => cardDef(id).name).join(AND);

/** 折行时数字和它说的东西不分开，只在逗号后面断。英文的词之间本来就要断。 */
const unbroken = (text: string) => t(text.replace(/ /g, '\u00a0'), text);

/** 一句说明；有升级前的那一句时，变了的地方写成「6→8」。 */
function Wording({ text, was }: { text: string; was?: string }) {
  if (was === undefined) return unbroken(text);
  return (
    <span>
      {comparedText(was, text).map((part, i) =>
        part.was || part.fresh ? (
          <span key={i} className="tl-change">
            {part.was && <s>{part.was}→</s>}
            {unbroken(part.text)}
          </span>
        ) : (
          unbroken(part.text)
        ),
      )}
    </span>
  );
}

/** 一张牌两面的文字说明，各占一行。牌名和耗时卡面上已经有了。from 是升级前的那一张。 */
export function CardText({ id, from }: { id: string; from?: string }) {
  const sides = (card: string) => [
    effectText(cardDef(card), cardDef(card).exhaust),
    evolvedText(card),
  ];
  const [plain, evolved] = sides(id);
  const was = from ? sides(from) : [];
  return (
    <>
      <span>
        <Wording text={plain} was={was[0]} />
      </span>
      <span className="is-evolved">
        <Icon name="spark" label={t('进化后', 'Evolved')} /> <Wording text={evolved} was={was[1]} />
      </span>
    </>
  );
}

/** 牌组：同名牌合成一张并标数量。upgrade 表示在挑升级哪一张，每张都画成升级后的样子，写明从几变成几。 */
export function DeckGrid({
  deck,
  selected,
  tag,
  onPick,
  upgrade = false,
}: {
  deck: string[];
  selected?: string | null;
  /** 选中的那张上写的短标签。 */
  tag?: string;
  onPick: (id: string) => void;
  upgrade?: boolean;
}) {
  const counts = new Map<string, number>();
  for (const id of deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  return (
    <div className="tl-grid">
      {[...counts].map(([id, count]) => (
        <Card
          key={id}
          id={upgrade ? `${id}+` : id}
          from={upgrade ? id : undefined}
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
