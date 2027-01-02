// 战斗场景：搭档在左，敌人在右。敌人的血量在它头顶，首领的横在最上面；自己的在最下面一行。
import { useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode, RefObject } from 'react';
import { CHARGE_CAP, countOf, DELAY_LIMIT } from '../game/battle';
import { FORM_NAMES, lootOf, usesCharge } from '../game/content';
import { chapterAt, CHAPTERS, LAST_STOP } from '../game/journey';
import type { Battle, BattleEvent, Enemy } from '../game/types';
import { Burst } from './Burst';
import { landsOn } from './cues';
import type { Cast } from './cues';
import { Icon } from './icons';
import type { IconName } from './icons';
import { calm } from './replay';
import type { Frame } from './replay';
import { Figure, spriteSize, useScale } from './Sprite';
import { COMMA, t } from '../lang';

/** 每一章的背景：街道、荒野、裂谷；最后的首领在被侵蚀的数码世界。 */
const PLACES = [
  'chapter-01-dusk-street-v1.webp',
  'chapter-02-data-wilderness-v1.webp',
  'chapter-04-dark-rift-v1.webp',
  'chapter-05-final-corruption-v1.webp',
];
/** 写在 CSS 变量里的相对路径会按样式表的位置解析，所以先换成绝对地址。 */
export const backdrop = (index: number) => {
  const place = PLACES[index === LAST_STOP ? CHAPTERS.length : chapterAt(index)];
  return {
    '--place': `url("${new URL(`${import.meta.env.BASE_URL}backgrounds/${place}`, document.baseURI).href}")`,
  } as CSSProperties;
};

/** 生命条；after 为选中的牌打出后剩下的生命。底下的一条只跟真实生命走，将要失去的一段盖在上面闪：
    要是预览时就缩短，打出的一刻会先涨回去再掉一次。 */
function Bar({
  value,
  after = value,
  max,
  block = 0,
}: {
  value: number;
  after?: number;
  max: number;
  block?: number;
}) {
  const width = (hp: number) => `${Math.max(0, Math.min(100, (hp / max) * 100))}%`;
  const low = Math.min(value, after);
  const high = Math.max(value, after);
  return (
    <span className={`tl-bar${block > 0 ? ' is-guarded' : ''}`}>
      <i style={{ width: width(value) }} />
      {high > low && (
        <u
          className={after > value ? 'is-gain' : ''}
          style={{ left: width(low), right: `calc(100% - ${width(high)})` }}
        />
      )}
    </span>
  );
}

function Status({
  icon,
  label,
  children,
}: {
  icon?: IconName;
  label?: string;
  children: ReactNode;
}) {
  return (
    <b className={`tl-status${icon ? ` is-${icon}` : ''}`}>
      {icon && <Icon name={icon} label={label} />}
      {children}
    </b>
  );
}

/** 韧性：打空就露出破绽，这时击败它会掉牌。选中的牌会打掉的几格先闪。 */
function Poise({ enemy, after }: { enemy: Enemy; after?: Enemy }) {
  if (enemy.broken)
    return (
      <b className="tl-broken">
        {t('破绽', 'Break')} ×1.5
        {lootOf(enemy.def.id) && (
          <Icon name="deck" label={t('现在击败会掉牌', 'Beat it now to get its card')} />
        )}
      </b>
    );
  const left = after?.broken ? 0 : (after?.poise ?? enemy.poise);
  return (
    <span
      className="tl-poise"
      role="img"
      aria-label={t(
        `韧性 ${enemy.poise}/${enemy.poiseMax}`,
        `Toughness ${enemy.poise}/${enemy.poiseMax}`,
      )}
    >
      {Array.from({ length: enemy.poiseMax }, (_, i) => (
        <i key={i} className={i < left ? 'is-on' : i < enemy.poise ? 'is-losing' : ''} />
      ))}
    </span>
  );
}

/** 噬能：满格六点。选中的牌会用掉的先闪，会得到的亮起来。 */
function Charge({ now, after = now }: { now: number; after?: number }) {
  return (
    <span
      className="tl-charge"
      role="img"
      aria-label={t(`噬能 ${now}/${CHARGE_CAP}`, `Charge ${now}/${CHARGE_CAP}`)}
    >
      <Icon name="charge" />
      {Array.from({ length: CHARGE_CAP }, (_, i) => (
        <i
          key={i}
          className={i < Math.min(now, after) ? 'is-on' : i < Math.max(now, after) ? 'is-next' : ''}
        />
      ))}
    </span>
  );
}

/** 一件事发生时飘出的字：谁头上、写什么、什么颜色。 */
function popOf(e: BattleEvent): { who: 'ally' | number; text: string; tone: string } | null {
  const foe = e.enemy ?? 0;
  switch (e.kind) {
    case 'hit':
      return {
        who: foe,
        text: e.amount ? `${e.amount}` : t('挡', 'Block'),
        tone: e.amount ? 'hit' : 'shield',
      };
    case 'burn':
      return { who: foe, text: `${e.amount}`, tone: 'burn' };
    case 'break':
      return { who: foe, text: t('破绽！', 'Break!'), tone: 'big' };
    case 'cancel':
      return { who: foe, text: t('打断', 'Stopped'), tone: 'good' };
    case 'shift':
      return {
        who: foe,
        text: `${e.amount! > 0 ? t('推迟', 'Delay') : t('提前', 'Early')} ${Math.abs(e.amount!)}`,
        tone: 'delay',
      };
    case 'drop':
      return {
        who: foe,
        text: e.source === 'steal' ? t('偷到！', 'Stolen!') : t('掉落！', 'Dropped!'),
        tone: 'big',
      };
    case 'attack':
      return {
        who: 'ally',
        text: e.player ? `－${e.player}` : t('挡住', 'Blocked'),
        tone: e.player ? 'hurt' : 'shield',
      };
    case 'dodge':
      return { who: 'ally', text: t('躲开', 'Dodged'), tone: 'shield' };
    case 'cost':
      return { who: 'ally', text: `－${e.amount}`, tone: 'hurt' };
    case 'shield':
      return { who: 'ally', text: `＋${e.amount}`, tone: 'shield' };
    case 'precise':
      return { who: 'ally', text: t('精准！', 'Perfect!'), tone: 'big' };
    case 'counter':
      return { who: 'ally', text: t('反击 ×2', 'Counter ×2'), tone: 'big' };
    case 'heal':
      return { who: e.enemy ?? 'ally', text: `＋${e.amount}`, tone: 'good' };
    case 'endure':
      return { who: 'ally', text: t('挺住！', 'Hang on!'), tone: 'big' };
    case 'energy':
      return { who: 'ally', text: `＋${e.amount}`, tone: 'charge' };
    default:
      return null;
  }
}

/** 落在这只数码兽身上的打击效果。只留最近几件，更早的已经播完。 */
function Bursts({
  who,
  id,
  frames,
  cast,
  batch,
}: {
  who: 'ally' | number;
  /** 立绘是谁，效果按它的大小来画。 */
  id: string;
  frames: Frame[];
  cast: Cast | null;
  batch: number;
}) {
  const body = spriteSize(id, useScale());
  return (
    <>
      {frames.map(
        (frame, index) =>
          index >= frames.length - 3 &&
          landsOn(frame, who) && (
            <Burst key={`${batch}-${index}`} cue={frame.cue} seed={batch * 31 + index} {...body} />
          ),
      )}
      {cast?.who === who && <Burst key={`${batch}-cast`} cue={cast.cue} seed={batch} {...body} />}
    </>
  );
}

function Pops({ who, frames, batch }: { who: 'ally' | number; frames: Frame[]; batch: number }) {
  return frames.map((frame, index) => {
    const pop = popOf(frame.event);
    if (!pop || pop.who !== who) return null;
    // 连续的数字左右错开，不会叠在一起。
    const shift = [0, 22, -20, 12, -10][index % 5];
    return (
      <b
        key={`${batch}-${index}`}
        className={`tl-pop is-${pop.tone}`}
        style={{ '--shift': `${shift}px` } as CSSProperties}
      >
        {pop.text}
      </b>
    );
  });
}

const MOVES = {
  /** 受击：闪白并后退。 */
  hit: (away: number): Keyframe[] => [
    { transform: 'none', filter: 'brightness(3)' },
    { transform: `translateX(${away * 9}px)`, filter: 'brightness(1.6)', offset: 0.3 },
    { transform: `translateX(${away * -4}px)`, filter: 'none', offset: 0.65 },
    { transform: 'none' },
  ],
  /** 出手：朝对方冲一下。 */
  lunge: (away: number): Keyframe[] => [
    { transform: 'none' },
    { transform: `translate(${away * 6}px, 2px)`, offset: 0.25 },
    { transform: `translate(${away * -26}px, ${away * 8}px)`, offset: 0.5 },
    { transform: 'none' },
  ],
  /** 闪避：侧身让开，只留一道残影。 */
  slip: (away: number): Keyframe[] => [
    { transform: 'none', opacity: 1 },
    { transform: `translateX(${away * 24}px)`, opacity: 0.35, offset: 0.35 },
    { transform: `translateX(${away * 24}px)`, opacity: 0.35, offset: 0.6 },
    { transform: 'none', opacity: 1 },
  ],
  /** 蓄势、举盾等不出手的动作。 */
  brace: (): Keyframe[] => [
    { transform: 'none', filter: 'none' },
    { transform: 'scale(1.06, 0.94)', filter: 'brightness(1.5)', offset: 0.4 },
    { transform: 'none', filter: 'none' },
  ],
};

/** 当前这件事让这只数码兽做什么动作。away 为它背离对手的方向：搭档向左，敌人向右。 */
function useMove(ref: RefObject<HTMLElement | null>, who: 'ally' | number, frame: Frame | null) {
  useEffect(() => {
    const e = frame?.event;
    const element = ref.current;
    if (!e || !element || calm()) return;
    const mine = who !== 'ally' && e.enemy === who;
    const move =
      who === 'ally' && !(e.kind === 'heal' && e.enemy !== undefined)
        ? e.kind === 'attack'
          ? e.player
            ? 'hit'
            : 'brace'
          : e.kind === 'cost'
            ? 'hit'
            : e.kind === 'dodge'
              ? 'slip'
              : e.kind === 'hit' && !e.source
                ? 'lunge'
                : ['shield', 'precise', 'counter', 'heal'].includes(e.kind)
                  ? 'brace'
                  : null
        : !mine
          ? null
          : ['hit', 'burn', 'break', 'kill'].includes(e.kind)
            ? 'hit'
            : e.kind === 'attack' || e.kind === 'dodge'
              ? 'lunge'
              : e.kind === 'act' || e.kind === 'rage' || e.kind === 'heal'
                ? 'brace'
                : null;
    if (move)
      element.animate(MOVES[move](who === 'ally' ? -1 : 1), {
        duration: move === 'lunge' ? 360 : 300,
        easing: 'ease-out',
      });
  }, [ref, who, frame]);
}

export type FoeState = 'idle' | 'option' | 'target';

function Foe({
  enemy,
  index,
  after,
  cursor,
  state,
  frame,
  frames,
  cast,
  batch,
  boss,
  alone,
  count,
  onTap,
}: {
  enemy: Enemy;
  index: number;
  after?: Enemy;
  cursor: number;
  state: FoeState;
  frame: Frame | null;
  frames: Frame[];
  cast: Cast | null;
  batch: number;
  /** 首领的血条横在最上面，状态也在那里；别的敌人血条在头顶，状态在脚下。 */
  boss: boolean;
  /** 只有它一个敌人，不用箭头指。 */
  alone: boolean;
  /** 会倒数的，还有几回合开炮。 */
  count: number | null;
  onTap: () => void;
}) {
  const size = spriteSize(enemy.def.id, useScale());
  const body = useRef<HTMLSpanElement>(null);
  useMove(body, index, frame);
  // 致命的那一下还站着，等到「击败」时才散去。
  const struck = frame?.event.kind === 'hit' || frame?.event.kind === 'burn';
  const dead = enemy.hp <= 0 && !(struck && frame.event.enemy === index);
  const hidden = enemy.def.vanishAfter !== undefined && cursor > enemy.def.vanishAfter;
  const aim = state !== 'idle' && (
    <span className="tl-aim">
      <Icon name="down" size={18} />
    </span>
  );
  const statuses = (
    <span className="tl-statuses">
      {enemy.block > 0 && (
        <Status icon="shield" label={t('护盾', 'Shield')}>
          {enemy.block}
        </Status>
      )}
      {enemy.burn > 0 && (
        <Status icon="flame" label={t('灼烧', 'Burn')}>
          {enemy.burn}
        </Status>
      )}
      {enemy.strength > 0 && (
        <Status icon="up" label={t('每段伤害加值', 'Bonus damage per hit')}>
          {enemy.strength}
        </Status>
      )}
      {enemy.delayed > 0 && (
        <Status icon="delay" label={t('已推迟', 'Delayed')}>
          {enemy.delayed}/{DELAY_LIMIT}
        </Status>
      )}
      {enemy.def.rule === 'armor' && !enemy.broken && (
        <Status>{t('伤害减半', 'Half damage')}</Status>
      )}
      {enemy.guarding && !enemy.broken && <Status>{t('举盾', 'Shield up')}</Status>}
      {hidden && <Status>{t('隐身', 'Hidden')}</Status>}
    </span>
  );
  const loss = after ? enemy.hp - Math.max(0, after.hp) : 0;
  return (
    <button
      type="button"
      data-foe={index}
      // 血条按身高摆在头顶。
      style={{ '--w': `${size.width}px`, '--h': `${size.height}px` } as CSSProperties}
      className={`tl-foe is-${state}${dead ? ' is-dead' : ''}${hidden ? ' is-hidden' : ''}${enemy.broken ? ' is-broken' : ''}`}
      onClick={onTap}
      disabled={dead}
      aria-label={`${enemy.def.name}${COMMA}${t('生命', 'HP')} ${Math.max(0, enemy.hp)}/${enemy.def.hp}`}
    >
      <span className="tl-plate">
        {!boss && !alone && aim}
        {count !== null && (
          <b
            className={`tl-count${count ? '' : ' is-now'}`}
            aria-label={t(`还有 ${count} 回合开炮`, `Fires in ${count} turns`)}
          >
            {count}
          </b>
        )}
        <span className={`tl-plate-name${enemy.def.rule ? ' is-elite' : ''}`}>
          <strong>
            {enemy.def.rule && <Icon name="horns" label={t('精英', 'Elite')} />}
            {enemy.def.name}
          </strong>
          <span>
            {loss > 0 && <em>－{loss}</em>}
            {Math.max(0, enemy.hp)}
          </span>
        </span>
        <Bar value={enemy.hp} after={after?.hp} max={enemy.def.hp} block={enemy.block} />
        <Poise enemy={enemy} after={after} />
        {boss && statuses}
      </span>
      {!boss && statuses}
      <Figure id={enemy.def.id} body={body}>
        {boss && aim}
        <Bursts who={index} id={enemy.def.id} frames={frames} cast={cast} batch={batch} />
        <Pops who={index} frames={frames} batch={batch} />
      </Figure>
    </button>
  );
}

/** 敌人站的地方。战斗与途中共用，走进下一场时它们就在原处。 */
export function Foes({ ids, children }: { ids: string[]; children: ReactNode }) {
  const scale = useScale();
  // 最高的一只也要留在血条下面，所以矮屏上站得低一些。
  const tall = Math.max(...ids.map((id) => spriteSize(id, scale).height));
  return (
    <div
      className={`tl-foes${ids.length > 1 ? ' is-several' : ''}`}
      style={{ '--tall': `${tall}px` } as CSSProperties}
    >
      {children}
    </div>
  );
}

/** 名字、血条和生命数，占一行。 */
export function Vitals({
  name,
  hp,
  after = hp,
  max,
  block = 0,
  children,
}: {
  name: string;
  hp: number;
  /** 选中的事发生后剩下的生命。 */
  after?: number;
  max: number;
  block?: number;
  /** 名字后面的状态。 */
  children?: ReactNode;
}) {
  const change = after - hp;
  return (
    <span className="tl-plate">
      <strong>{name}</strong>
      {children}
      <Bar value={hp} after={after} max={max} block={block} />
      <span className="tl-hp">
        {change !== 0 && (
          <em className={change > 0 ? 'is-gain' : ''}>
            {change > 0 ? '＋' : '－'}
            {Math.abs(change)}
          </em>
        )}
        {hp}
        <small>/{max}</small>
      </span>
    </span>
  );
}

/** 搭档和它的血条：站在画面左边，血条占最下面一行。战斗与途中共用。 */
export function Ally({
  form,
  hp,
  after,
  max,
  block,
  body,
  down = false,
  figure,
  goals,
  charge,
  children,
}: {
  form: string;
  hp: number;
  /** 选中的事发生后剩下的生命。 */
  after?: number;
  max: number;
  block?: number;
  body?: RefObject<HTMLSpanElement | null>;
  down?: boolean;
  /** 叠在立绘上的飘字与效果。 */
  figure?: ReactNode;
  goals?: ReactNode;
  charge?: ReactNode;
  /** 名字后面的状态。 */
  children?: ReactNode;
}) {
  return (
    <div className={`tl-ally${down ? ' is-down' : ''}`} aria-label={t('搭档', 'Partner')}>
      <Figure id={form} body={body} flip>
        {figure}
      </Figure>
      {goals}
      {charge}
      <Vitals name={FORM_NAMES[form]} hp={hp} after={after} max={max} block={block}>
        {children}
      </Vitals>
    </div>
  );
}

export function Scene({
  battle: b,
  after,
  stage,
  boss,
  form,
  frame,
  frames,
  cast,
  batch,
  foeState,
  onFoe,
  onEmpty,
  goals,
  children,
}: {
  battle: Battle;
  /** 选中的牌打出后的战斗状态。 */
  after: Battle | null;
  stage: number;
  boss: boolean;
  form: string;
  frame: Frame | null;
  /** 已经播出的经过，用来留住还没飘完的字。 */
  frames: Frame[];
  cast: Cast | null;
  batch: number;
  foeState: (index: number) => FoeState;
  onFoe: (index: number) => void;
  onEmpty: () => void;
  /** 进化条件，有进展或点了进化时才有。 */
  goals?: ReactNode;
  children?: ReactNode;
}) {
  const body = useRef<HTMLSpanElement>(null);
  useMove(body, 'ally', frame);
  const block = after?.block ?? b.block;
  return (
    <section
      className="tl-scene"
      style={backdrop(stage)}
      aria-label={t('战场', 'Battlefield')}
      onClick={(event) => event.target === event.currentTarget && onEmpty()}
    >
      <Foes ids={b.enemies.map((enemy) => enemy.def.id)}>
        {b.enemies.map((enemy, index) => (
          <Foe
            key={index}
            enemy={enemy}
            index={index}
            after={after?.enemies[index]}
            cursor={b.cursor}
            state={foeState(index)}
            frame={frame}
            frames={frames}
            cast={cast}
            batch={batch}
            count={countOf(b, enemy)}
            boss={boss}
            alone={b.enemies.length === 1}
            onTap={() => onFoe(index)}
          />
        ))}
      </Foes>
      <Ally
        form={form}
        hp={b.hp}
        after={after?.hp}
        max={b.maxHp}
        block={b.block}
        body={body}
        down={b.hp <= 0}
        goals={goals}
        charge={usesCharge(b.partner) && <Charge now={b.charge} after={after?.charge} />}
        figure={
          <>
            <Bursts who="ally" id={form} frames={frames} cast={cast} batch={batch} />
            <Pops who="ally" frames={frames} batch={batch} />
          </>
        }
      >
        {b.dodge > 0 && (
          <Status icon="ghost" label={t('躲开接下来的攻击', 'Dodges the next attacks')}>
            ×{b.dodge}
          </Status>
        )}
        {b.counter && (
          <Status icon="counter" label={t('下次攻击', 'Next attack')}>
            ×2
          </Status>
        )}
        {b.rally > 0 && (
          <Status icon="up" label={t('每段伤害加值', 'Bonus damage per hit')}>
            {b.rally}
          </Status>
        )}
        {b.haste > 0 && (
          <Status icon="time" label={t('下一张牌耗时', "Next card's time")}>
            －{b.haste}
          </Status>
        )}
        {block > 0 && (
          <span
            key={b.block}
            className={`tl-block${after && after.block !== b.block ? ' is-next' : ''}`}
          >
            <Icon name="shield" size={14} label={t('护盾', 'Shield')} />
            {block}
          </span>
        )}
      </Ally>
      {children}
    </section>
  );
}
