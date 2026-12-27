// 战斗画面：手机竖屏优先，自上而下为敌人、时间轴、搭档、说明条、手牌、主按钮。
// 文字从简：平时只有图标和数字，说明条只在选牌、点敌人或刚结算时出现内容。
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ChevronsRight,
  ChevronsUp,
  Flame,
  Hammer,
  Heart,
  Layers,
  Menu,
  Shield,
  Sparkles,
  Swords,
  Timer,
} from 'lucide-react';
import {
  BOND_CAP,
  canEvolve,
  cardFace,
  currentForm,
  DELAY_LIMIT,
  KEEP_LIMIT,
  patternAt,
  preciseAt,
  ROUND_TICKS,
  RULES,
  sealsFrom,
} from '../game/battle';
import { FORM_NAMES, GAUNTLET } from '../game/content';
import type { Action, Battle, BattleEvent, Enemy } from '../game/types';
import { MiniCard } from './cards';
import { Sprite } from './Sprite';
import { ActionLabel, Timeline } from './Timeline';
import {
  defaultTick,
  describeEnemyAction,
  describeSelection,
  keptCards,
  previewAction,
  summarize,
  toAction,
} from './view';
import type { Selection } from './view';

// 敌人区沿用第一章的战斗背景。写在 CSS 变量里的相对路径会按样式表的位置解析，所以先换成绝对地址。
const backdropUrl = new URL(
  `${import.meta.env.BASE_URL}backgrounds/chapter-01-dusk-street-v1.webp`,
  document.baseURI,
).href;
export const BACKDROP = {
  '--tl-backdrop': `url("${backdropUrl}")`,
} as CSSProperties;

/** 血条；after 为选中的牌打出后剩下的生命，将要失去的一段高亮。 */
function Bar({ value, after = value, max }: { value: number; after?: number; max: number }) {
  const width = (hp: number) => `${Math.max(0, Math.min(100, (hp / max) * 100))}%`;
  return (
    <span className="tl-bar">
      <i style={{ width: width(after) }} />
      {after < value && <u style={{ left: width(after), right: `calc(100% - ${width(value)})` }} />}
    </span>
  );
}

/** 数值下降时返回一次「掉血」记录，用来播放飘字与受击动效。 */
function useDrop(value: number) {
  const [drop, setDrop] = useState<{ id: number; amount: number } | null>(null);
  const previous = useRef(value);
  useEffect(() => {
    const amount = previous.current - value;
    previous.current = value;
    if (amount > 0) setDrop((current) => ({ id: (current?.id ?? 0) + 1, amount }));
  }, [value]);
  return drop;
}

/** 与样式表用同一套断点。不读 innerHeight：手机缩放、地址栏收起时它不可靠。 */
function useMedia(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/** 敌人名称、血条、数值与状态占的高度；剩下的给立绘。 */
const ENEMY_TEXT_HEIGHT = 86;
/**
 * 敌人区占满其他部分用剩的高度，立绘按它实际的大小缩放。
 * 这样无论屏幕多矮、时间轴有几行，主按钮都不会被挤出屏幕。
 */
function useSpriteSize(count: number) {
  const ref = useRef<HTMLElement>(null);
  const [size, setSize] = useState(64);
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return;
    const measure = () => {
      const most = count > 1 ? 112 : 140;
      const room = Math.min(field.clientHeight - ENEMY_TEXT_HEIGHT, field.clientWidth / count - 32);
      setSize(Math.round(Math.max(36, Math.min(most, room))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(field);
    return () => observer.disconnect();
  }, [count]);
  return [ref, size] as const;
}

function EnemyUnit({
  enemy,
  after,
  size,
  zoom,
  cursor,
  state,
  onTap,
}: {
  enemy: Enemy;
  after?: Enemy;
  size: number;
  zoom: number;
  cursor: number;
  state: 'idle' | 'option' | 'target';
  onTap: () => void;
}) {
  const dead = enemy.hp <= 0;
  const drop = useDrop(enemy.hp);
  const hidden = enemy.def.vanishAfter !== undefined && cursor > enemy.def.vanishAfter;
  const willBreak = !enemy.broken && !!after?.broken;
  return (
    <button
      type="button"
      className={`tl-enemy tl-enemy-${state}${dead ? ' is-dead' : ''}${hidden ? ' is-hidden' : ''}${enemy.broken ? ' is-broken' : ''}`}
      onClick={onTap}
      disabled={dead}
      aria-label={`${enemy.def.name}，生命 ${Math.max(0, enemy.hp)}/${enemy.def.hp}`}
    >
      <span key={drop?.id ?? 0} className={`tl-sprite${drop ? ' is-hit' : ''}`}>
        <Sprite id={enemy.def.id} size={size} zoom={zoom} />
        {drop && <b className="tl-float">－{drop.amount}</b>}
      </span>
      <span className="tl-enemy-name">{enemy.def.name}</span>
      <Bar value={enemy.hp} after={after?.hp} max={enemy.def.hp} />
      <span className="tl-enemy-numbers">
        <span>
          <Heart size={10} aria-hidden="true" />
          {Math.max(0, enemy.hp)}
          {after && after.hp < enemy.hp && (
            <b className="tl-loss">－{enemy.hp - Math.max(0, after.hp)}</b>
          )}
        </span>
        <span className={`tl-poise${enemy.broken || willBreak ? ' is-broken' : ''}`} title="韧性">
          <Hammer size={10} aria-hidden="true" />
          {enemy.broken || willBreak ? '破绽' : `${after?.poise ?? enemy.poise}/${enemy.poiseMax}`}
        </span>
      </span>
      <span className="tl-statuses">
        {enemy.burn > 0 && (
          <b className="tl-status tl-status-burn">
            <Flame size={10} aria-label="灼烧" />
            {enemy.burn}
          </b>
        )}
        {enemy.delayed > 0 && (
          <b className="tl-status tl-status-delay">
            <ChevronsRight size={10} aria-label="已推迟" />
            {enemy.delayed}/{DELAY_LIMIT}
          </b>
        )}
        {enemy.block > 0 && (
          <b className="tl-status tl-status-block">
            <Shield size={10} aria-label="护盾" />
            {enemy.block}
          </b>
        )}
        {enemy.strength > 0 && (
          <b className="tl-status tl-status-strength">
            <ChevronsUp size={10} aria-label="每段伤害加值" />
            {enemy.strength}
          </b>
        )}
        {enemy.guarding && !enemy.broken && <b className="tl-status">举盾</b>}
        {hidden && <b className="tl-status">隐身</b>}
      </span>
    </button>
  );
}

/** 从结算记录里挑出最多 limit 条：先留坏消息，再留好消息，顺序不变。 */
function pickEvents(events: BattleEvent[], limit: number) {
  if (events.length <= limit) return events;
  const keep = new Set<BattleEvent>();
  for (const tone of ['bad', 'good', 'info'] as const)
    for (const event of events) if (event.tone === tone && keep.size < limit) keep.add(event);
  return events.filter((event) => keep.has(event));
}

function Events({ events, log = false }: { events: BattleEvent[]; log?: boolean }) {
  return (
    <ul className={`tl-events${log ? ' is-log' : ''}`}>
      {events.map((event, index) => (
        <li key={index} className={`is-${event.tone}`}>
          {event.text}
        </li>
      ))}
    </ul>
  );
}

interface Inspect {
  enemy: number;
  action?: number;
}

export function BattleView({
  battle: b,
  stageIndex,
  onAction,
  onOpen,
}: {
  battle: Battle;
  stageIndex: number;
  onAction: (action: Action) => void;
  onOpen: (sheet: 'menu' | 'deck') => void;
}) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [tick, setTick] = useState<number | null>(null);
  const [inspect, setInspect] = useState<Inspect | null>(null);
  const [pins, setPins] = useState<[uid: number, keep: boolean][]>([]);
  const short = useMedia('(max-height: 700px)');
  const tiny = useMedia('(max-height: 600px)');
  const [fieldRef, spriteSize] = useSpriteSize(b.enemies.length);
  const playerDrop = useDrop(b.hp);

  // 进入新回合后清掉上一回合的选择。
  useEffect(() => {
    setSelection(null);
    setInspect(null);
    setPins([]);
  }, [b.round]);

  const choice = selection ? describeSelection(b, selection) : null;
  const activeTarget = choice?.targets?.length
    ? target !== null && choice.targets.includes(target)
      ? target
      : choice.targets[0]
    : undefined;
  const placing = choice?.needsTick && choice.playable ? choice : null;
  const activeTick = placing
    ? (tick ?? defaultTick(b, placing.effect!, placing.landing))
    : undefined;
  const planned =
    placing && activeTick ? sealsFrom(b, placing.effect!, activeTick, placing.landing) : [];
  const action =
    selection && choice?.playable ? toAction(selection, activeTarget, activeTick) : null;
  const preview = action ? previewAction(b, action) : null;

  const kept = keptCards(b, pins);
  const end: Action = { type: 'end', keep: kept };
  const endPreview = previewAction(b, end);

  const isGuard = !!choice?.effect && !!(choice.effect.shield || choice.effect.burnShield);
  const precise = !!choice && isGuard && choice.time > 0 && preciseAt(b, choice.landing);
  // 选中进化时，手牌先翻给玩家看。
  const showEvolved = b.evolved || selection?.kind === 'evolve';
  const form = currentForm(b);
  const living = b.enemies.filter((e) => e.hp > 0).length;

  const clear = () => {
    setSelection(null);
    setInspect(null);
    setTick(null);
  };
  const commit = () => {
    if (!action) return;
    onAction(action);
    clear();
  };
  const select = (next: Selection) => {
    const same =
      selection?.kind === next.kind &&
      (next.kind !== 'card' || (selection.kind === 'card' && selection.uid === next.uid));
    // 第二次点同一张牌直接打出，省一次确认。
    if (same && action) return commit();
    clear();
    if (!same) setSelection(next);
  };
  const tapEnemy = (index: number) => {
    if (choice?.targets?.includes(index)) {
      if (index === activeTarget) commit();
      else setTarget(index);
      return;
    }
    clear();
    if (inspect?.enemy !== index || inspect.action !== undefined) setInspect({ enemy: index });
  };
  const togglePin = (uid: number) =>
    setPins([...pins.filter(([pinned]) => pinned !== uid), [uid, !kept.includes(uid)]]);

  const inspected = inspect ? b.enemies[inspect.enemy] : null;
  const inspectedAction =
    inspected && inspect?.action !== undefined ? inspected.actions[inspect.action] : null;
  // 说明条高度固定：矮屏少显示几条预览，并优先保留对玩家不利的结果。
  const previewEvents =
    preview && selection?.kind === 'card'
      ? pickEvents(preview.events, tiny ? 1 : short ? 2 : 3)
      : [];

  return (
    <div className="tl-battle">
      <header className="tl-top">
        <button type="button" className="tl-icon-button" onClick={() => onOpen('menu')}>
          <Menu size={18} />
          <span className="tl-sr">菜单</span>
        </button>
        <div className="tl-top-title">
          <strong>{GAUNTLET[stageIndex].label}</strong>
          <span
            className="tl-dots"
            role="img"
            aria-label={`第 ${stageIndex + 1} 场，共 ${GAUNTLET.length} 场`}
          >
            {GAUNTLET.map((stage, index) => (
              <i
                key={stage.label}
                className={index < stageIndex ? 'is-done' : index === stageIndex ? 'is-now' : ''}
              />
            ))}
          </span>
        </div>
        <span className="tl-round">第 {b.round} 回合</span>
        <button type="button" className="tl-icon-button" onClick={() => onOpen('deck')}>
          <Layers size={18} />
          <span className="tl-sr">牌组</span>
        </button>
      </header>

      <section ref={fieldRef} className="tl-field" aria-label="敌人" style={BACKDROP}>
        {b.enemies.map((enemy, index) => (
          <EnemyUnit
            key={index}
            enemy={enemy}
            after={preview?.battle.enemies[index]}
            size={spriteSize}
            // 同场有几个敌人时保持体型差别，单个敌人放大些撑满画面。
            zoom={b.enemies.length > 1 ? 1 : 1.5}
            cursor={b.cursor}
            state={
              choice?.targets?.includes(index)
                ? index === activeTarget
                  ? 'target'
                  : 'option'
                : 'idle'
            }
            onTap={() => tapEnemy(index)}
          />
        ))}
      </section>

      <Timeline
        battle={b}
        choice={choice}
        precise={precise}
        after={preview?.battle ?? null}
        planned={planned}
        pickedTick={activeTick}
        active={inspect}
        onInspect={(enemy, actionIndex) => {
          clear();
          setInspect({ enemy, action: actionIndex });
        }}
        onPickTick={(at) => (at === activeTick ? commit() : setTick(at))}
      />

      <section className={`tl-partner${b.evolved ? ' is-evolved' : ''}`} aria-label="搭档">
        <span
          key={`${form}-${playerDrop?.id ?? 0}`}
          className={`tl-sprite${playerDrop ? ' is-hit' : ''}${b.evolved ? ' is-evolved' : ''}`}
        >
          <Sprite id={form} size={short ? 48 : 64} />
          {playerDrop && <b className="tl-float">－{playerDrop.amount}</b>}
        </span>
        <div className="tl-partner-main">
          <span className="tl-partner-name">
            {FORM_NAMES[form]}
            {b.block > 0 && (
              <b className="tl-status tl-status-block">
                <Shield size={10} aria-label="护盾" />
                {b.block}
              </b>
            )}
            {b.counter && (
              <b className="tl-status tl-status-counter">
                <Swords size={10} aria-label="下次攻击" />
                ×2
              </b>
            )}
            {b.rally > 0 && (
              <b className="tl-status tl-status-strength">
                <ChevronsUp size={10} aria-label="每段伤害加值" />
                {b.rally}
              </b>
            )}
            {b.haste > 0 && (
              <b className="tl-status">
                <Timer size={10} aria-label="下一张牌耗时" />－{b.haste}
              </b>
            )}
          </span>
          <span className="tl-hp-row">
            <Bar value={b.hp} after={preview?.battle.hp} max={b.maxHp} />
            <em>
              {b.hp}/{b.maxHp}
            </em>
          </span>
          <span
            className={`tl-bond${b.bond >= RULES.evolveCost ? ' is-ready' : ''}`}
            role="img"
            aria-label={`羁绊 ${b.bond}，上限 ${BOND_CAP}`}
          >
            <Sparkles size={11} aria-hidden="true" />
            {Array.from({ length: BOND_CAP }, (_, i) => (
              <i key={i} className={i < b.bond ? 'is-on' : ''} />
            ))}
          </span>
        </div>
        <button
          type="button"
          className={`tl-evolve${canEvolve(b) ? ' is-ready' : ''}${selection?.kind === 'evolve' ? ' is-selected' : ''}`}
          disabled={b.evolved}
          onClick={() => select({ kind: 'evolve' })}
        >
          <strong>{b.evolved ? '进化中' : '进化'}</strong>
          {!b.evolved && (
            <small>
              <Sparkles size={10} aria-hidden="true" />
              {RULES.evolveCost}
            </small>
          )}
        </button>
      </section>

      <section className="tl-info" aria-live="polite">
        {choice ? (
          <>
            <p className="tl-info-title">
              <strong>{choice.title}</strong>
              {choice.time > 0 && choice.landing <= ROUND_TICKS && (
                <span>→ 时刻 {choice.landing}</span>
              )}
              {precise && <b>精准</b>}
              {!choice.playable && <em>{choice.blocked}</em>}
            </p>
            <p className="tl-info-text">{choice.text}</p>
            <Events events={previewEvents} />
          </>
        ) : inspected ? (
          <>
            <p className="tl-info-title">
              <strong>{inspected.def.name}</strong>
              {!inspectedAction && <span>下回合</span>}
            </p>
            {inspectedAction ? (
              <p className="tl-info-text">{describeEnemyAction(inspected, inspectedAction)}</p>
            ) : (
              <p className="tl-info-next">
                {patternAt(inspected, b.round + 1).map((item, index) => (
                  <span key={index}>
                    <b>{item.at}</b>
                    {item.name}
                    <ActionLabel enemy={inspected} action={item} />
                  </span>
                ))}
              </p>
            )}
            {!inspectedAction && inspected.def.trait && (
              <p className="tl-info-trait">{inspected.def.trait}</p>
            )}
          </>
        ) : b.events.length ? (
          <Events key={`${b.round}-${b.cursor}`} events={pickEvents(b.events, tiny ? 3 : 4)} log />
        ) : (
          // 只在一局的第一回合提示一次操作方式，其余时候留白。
          stageIndex === 0 &&
          b.round === 1 &&
          b.cursor === 0 && <p className="tl-info-hint">点牌预览，再点一次打出</p>
        )}
      </section>

      <section className="tl-hand" aria-label="手牌">
        {b.hand.map((card, index) => {
          const face = cardFace(card.id, showEvolved);
          const time = Math.max(0, face.time - b.haste);
          const selected = selection?.kind === 'card' && selection.uid === card.uid;
          return (
            <MiniCard
              key={card.uid}
              id={card.id}
              index={index}
              evolved={showEvolved}
              face={face}
              time={time}
              parts={summarize(face, b)}
              selected={selected}
              dim={b.cursor + time > ROUND_TICKS}
              tag={b.hand.length > KEEP_LIMIT && kept.includes(card.uid) ? '留' : undefined}
              onClick={() => select({ kind: 'card', uid: card.uid })}
            />
          );
        })}
        {!b.hand.length && <p className="tl-hand-empty">手牌已打完</p>}
      </section>

      <footer className="tl-bottom">
        {selection ? (
          <>
            <button type="button" className="tl-button" onClick={clear}>
              取消
            </button>
            {selection.kind === 'card' && b.hand.length > KEEP_LIMIT && (
              <button
                type="button"
                className="tl-button"
                aria-pressed={kept.includes(selection.uid)}
                onClick={() => togglePin(selection.uid)}
              >
                {kept.includes(selection.uid) ? '不留' : '留牌'}
              </button>
            )}
            <button
              type="button"
              className="tl-button tl-button-primary"
              disabled={!action}
              onClick={commit}
            >
              {selection.kind === 'evolve'
                ? '确认进化'
                : living > 1 && activeTarget !== undefined
                  ? `打出 → ${b.enemies[activeTarget].def.name}`
                  : '打出'}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="tl-button tl-button-end"
            onClick={() => {
              clear();
              onAction(end);
            }}
          >
            <span>结束回合</span>
            {endPreview?.battle.outcome === 'lost' ? (
              <small className="is-danger">会被击败</small>
            ) : endPreview?.hpLost ? (
              <small>
                <Heart size={12} aria-hidden="true" /> －{endPreview.hpLost}
              </small>
            ) : null}
          </button>
        )}
      </footer>
    </div>
  );
}
