// 战斗场景：敌人在右上，搭档在左下，血量与状态贴着各自的数码兽。
import { useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode, RefObject } from 'react';
import { DELAY_LIMIT } from '../game/battle';
import { FORM_NAMES, lootOf } from '../game/content';
import type { Battle, BattleEvent, Enemy } from '../game/types';
import { Burst } from './Burst';
import { landsOn } from './cues';
import type { Cast } from './cues';
import { Icon } from './icons';
import type { IconName } from './icons';
import { calm } from './replay';
import type { Frame } from './replay';
import { fitSprite, Sprite } from './Sprite';
import { useSize } from './useSize';
import type { Size } from './useSize';

/** 每一场的背景：街道、荒野、裂谷，最后是被侵蚀的数码世界。 */
const PLACES = [
  'chapter-01-dusk-street-v1.webp',
  'chapter-01-dusk-street-v1.webp',
  'chapter-02-data-wilderness-v1.webp',
  'chapter-02-data-wilderness-v1.webp',
  'chapter-04-dark-rift-v1.webp',
  'chapter-05-final-corruption-v1.webp',
];
/** 写在 CSS 变量里的相对路径会按样式表的位置解析，所以先换成绝对地址。 */
export const backdrop = (stage: number) =>
  ({
    '--place': `url("${new URL(`${import.meta.env.BASE_URL}backgrounds/${PLACES[stage]}`, document.baseURI).href}")`,
  }) as CSSProperties;

/** 生命条；after 为选中的牌打出后剩下的生命，将要失去的一段会闪。 */
export function Bar({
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
      <i style={{ width: width(low) }} />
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
  const left = after?.broken ? 0 : (after?.poise ?? enemy.poise);
  return (
    <span className="tl-stagger">
      {enemy.broken ? (
        <b className="tl-broken">破绽 ×1.5</b>
      ) : (
        <span className="tl-poise" role="img" aria-label={`韧性 ${enemy.poise}/${enemy.poiseMax}`}>
          {Array.from({ length: enemy.poiseMax }, (_, i) => (
            <i key={i} className={i < left ? 'is-on' : i < enemy.poise ? 'is-losing' : ''} />
          ))}
        </span>
      )}
      {lootOf(enemy.def.id) && <Icon name="deck" label="破绽时击败会掉牌" />}
    </span>
  );
}

/** 一件事发生时飘出的字：谁头上、写什么、什么颜色。 */
function popOf(e: BattleEvent): { who: 'ally' | number; text: string; tone: string } | null {
  const foe = e.enemy ?? 0;
  switch (e.kind) {
    case 'hit':
      return { who: foe, text: e.amount ? `${e.amount}` : '挡', tone: e.amount ? 'hit' : 'shield' };
    case 'burn':
      return { who: foe, text: `${e.amount}`, tone: 'burn' };
    case 'break':
      return { who: foe, text: '破绽！', tone: 'big' };
    case 'cancel':
      return { who: foe, text: '打断', tone: 'good' };
    case 'shift':
      return {
        who: foe,
        text: `${e.amount! > 0 ? '推迟' : '提前'} ${Math.abs(e.amount!)}`,
        tone: 'delay',
      };
    case 'drop':
      return { who: foe, text: '掉落！', tone: 'big' };
    case 'attack':
      return {
        who: 'ally',
        text: e.player ? `－${e.player}` : '挡住',
        tone: e.player ? 'hurt' : 'shield',
      };
    case 'dodge':
      return { who: 'ally', text: '躲开', tone: 'shield' };
    case 'cost':
      return { who: 'ally', text: `－${e.amount}`, tone: 'hurt' };
    case 'shield':
      return { who: 'ally', text: `＋${e.amount}`, tone: 'shield' };
    case 'precise':
      return { who: 'ally', text: '精准！', tone: 'big' };
    case 'counter':
      return { who: 'ally', text: '反击 ×2', tone: 'big' };
    case 'heal':
      return { who: 'ally', text: `＋${e.amount}`, tone: 'good' };
    default:
      return null;
  }
}

/** 落在这只数码兽身上的打击效果。只留最近几件，更早的已经播完。 */
function Bursts({
  who,
  frames,
  cast,
  batch,
  body,
}: {
  who: 'ally' | number;
  frames: Frame[];
  cast: Cast | null;
  batch: number;
  /** 立绘实际画面的大小。 */
  body: { width: number; height: number };
}) {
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
      who === 'ally'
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
              : e.kind === 'act' || e.kind === 'rage'
                ? 'brace'
                : null;
    if (move)
      element.animate(MOVES[move](who === 'ally' ? -1 : 1), {
        duration: move === 'lunge' ? 360 : 300,
        easing: 'ease-out',
      });
  }, [ref, who, frame]);
}

/** 搭档立绘的大小：站在画面左下的近处。 */
export const allyRoom = ({ width, height }: Size) =>
  Math.round(Math.max(64, Math.min(170, height * 0.46, width * 0.4)));

export type FoeState = 'idle' | 'option' | 'target';

function Foe({
  enemy,
  index,
  after,
  size,
  zoom,
  cursor,
  state,
  frame,
  frames,
  cast,
  batch,
  onTap,
}: {
  enemy: Enemy;
  index: number;
  after?: Enemy;
  size: number;
  zoom: number;
  cursor: number;
  state: FoeState;
  frame: Frame | null;
  frames: Frame[];
  cast: Cast | null;
  batch: number;
  onTap: () => void;
}) {
  const figure = useRef<HTMLSpanElement>(null);
  useMove(figure, index, frame);
  // 致命的那一下还站着，等到「击败」时才散去。
  const struck = frame?.event.kind === 'hit' || frame?.event.kind === 'burn';
  const dead = enemy.hp <= 0 && !(struck && frame.event.enemy === index);
  const hidden = enemy.def.vanishAfter !== undefined && cursor > enemy.def.vanishAfter;
  const loss = after ? enemy.hp - Math.max(0, after.hp) : 0;
  return (
    <button
      type="button"
      data-foe={index}
      className={`tl-foe is-${state}${dead ? ' is-dead' : ''}${hidden ? ' is-hidden' : ''}${enemy.broken ? ' is-broken' : ''}`}
      onClick={onTap}
      disabled={dead}
      aria-label={`${enemy.def.name}，生命 ${Math.max(0, enemy.hp)}/${enemy.def.hp}`}
    >
      <span className="tl-plate">
        <span className="tl-plate-name">
          <strong>{enemy.def.name}</strong>
          <span>
            {loss > 0 && <em>－{loss}</em>}
            {Math.max(0, enemy.hp)}
          </span>
        </span>
        <Bar value={enemy.hp} after={after?.hp} max={enemy.def.hp} block={enemy.block} />
        <Poise enemy={enemy} after={after} />
        <span className="tl-statuses">
          {enemy.block > 0 && (
            <Status icon="shield" label="护盾">
              {enemy.block}
            </Status>
          )}
          {enemy.burn > 0 && (
            <Status icon="flame" label="灼烧">
              {enemy.burn}
            </Status>
          )}
          {enemy.strength > 0 && (
            <Status icon="up" label="每段伤害加值">
              {enemy.strength}
            </Status>
          )}
          {enemy.delayed > 0 && (
            <Status icon="delay" label="已推迟">
              {enemy.delayed}/{DELAY_LIMIT}
            </Status>
          )}
          {enemy.guarding && !enemy.broken && <Status>举盾</Status>}
          {hidden && <Status>隐身</Status>}
        </span>
      </span>
      <span className="tl-figure" style={{ width: size, height: size }}>
        <span ref={figure}>
          <Sprite id={enemy.def.id} size={size} zoom={zoom} />
        </span>
        {state !== 'idle' && (
          <span className="tl-aim">
            <Icon name="down" size={18} />
          </span>
        )}
        <Bursts
          who={index}
          frames={frames}
          cast={cast}
          batch={batch}
          body={fitSprite(enemy.def.id, size, zoom)}
        />
        <Pops who={index} frames={frames} batch={batch} />
      </span>
    </button>
  );
}

export function Scene({
  battle: b,
  after,
  stage,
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
  form: string;
  frame: Frame | null;
  /** 已经播出的经过，用来留住还没飘完的字。 */
  frames: Frame[];
  cast: Cast | null;
  batch: number;
  foeState: (index: number) => FoeState;
  onFoe: (index: number) => void;
  onEmpty: () => void;
  /** 进化条件，选定路线之前才有。 */
  goals?: ReactNode;
  children?: ReactNode;
}) {
  const [scene, { width, height }] = useSize<HTMLElement>({ width: 390, height: 300 });
  const [foes, { height: room }] = useSize<HTMLDivElement>({ width: 390, height: 190 });
  const ally = useRef<HTMLSpanElement>(null);
  useMove(ally, 'ally', frame);
  const several = b.enemies.length > 1;
  const foeSize = Math.round(
    several
      ? Math.max(48, Math.min(160, room - 46, width * 0.36))
      : Math.max(72, Math.min(250, room, width * 0.58)),
  );
  const allySize = allyRoom({ width, height });
  const loss = after ? b.hp - after.hp : 0;
  return (
    <section
      ref={scene}
      className={`tl-scene${several ? ' is-several' : ''}`}
      style={backdrop(stage)}
      aria-label="战场"
      onClick={(event) => event.target === event.currentTarget && onEmpty()}
    >
      <div ref={foes} className="tl-foes" style={{ '--ally': `${allySize}px` } as CSSProperties}>
        {b.enemies.map((enemy, index) => (
          <Foe
            key={index}
            enemy={enemy}
            index={index}
            after={after?.enemies[index]}
            size={foeSize}
            // 同场有几个敌人时保持体型差别，单个敌人放大些撑满画面。
            zoom={several ? 1.4 : 2.2}
            cursor={b.cursor}
            state={foeState(index)}
            frame={frame}
            frames={frames}
            cast={cast}
            batch={batch}
            onTap={() => onFoe(index)}
          />
        ))}
      </div>
      <div className={`tl-ally${b.hp <= 0 ? ' is-down' : ''}`} aria-label="搭档">
        <span className="tl-figure" style={{ width: allySize, height: allySize }}>
          <span ref={ally}>
            <Sprite key={form} id={form} size={allySize} zoom={2} flip />
          </span>
          <Bursts
            who="ally"
            frames={frames}
            cast={cast}
            batch={batch}
            body={fitSprite(form, allySize, 2)}
          />
          <Pops who="ally" frames={frames} batch={batch} />
        </span>
        <span className="tl-plate">
          {goals}
          <span className="tl-statuses">
            {b.dodge > 0 && (
              <Status icon="ghost" label="躲开接下来的攻击">
                ×{b.dodge}
              </Status>
            )}
            {b.counter && (
              <Status icon="counter" label="下次攻击">
                ×2
              </Status>
            )}
            {b.rally > 0 && (
              <Status icon="up" label="每段伤害加值">
                {b.rally}
              </Status>
            )}
            {b.haste > 0 && (
              <Status icon="time" label="下一张牌耗时">
                －{b.haste}
              </Status>
            )}
          </span>
          <span className="tl-plate-name">
            <strong>{FORM_NAMES[form]}</strong>
            {(after?.block ?? b.block) > 0 && (
              <span
                key={b.block}
                className={`tl-block${after && after.block !== b.block ? ' is-next' : ''}`}
              >
                <Icon name="shield" size={14} label="护盾" />
                {after?.block ?? b.block}
              </span>
            )}
            <span>
              {loss > 0 && <em>－{loss}</em>}
              {b.hp}
              <small>/{b.maxHp}</small>
            </span>
          </span>
          <Bar value={b.hp} after={after?.hp} max={b.maxHp} block={b.block} />
        </span>
      </div>
      {children}
    </section>
  );
}
