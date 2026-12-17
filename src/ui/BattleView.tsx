// 时间轴战斗画面：手机竖屏优先，自上而下为敌人、时间轴、搭档、说明条、手牌、主按钮。
// 文字从简：平时只有图标和数字，说明条只在选牌、点敌人或刚结算时出现内容。
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ChevronsUp,
  Flame,
  Hammer,
  Heart,
  Layers,
  Menu,
  Shield,
  Sparkles,
  Sword,
} from 'lucide-react';
import { ATTRIBUTE_NAMES, AttributeLabel } from './AttributeLabel';
import { Sprite } from './Sprite';
import {
  BOND_CAP,
  canEvolve,
  cardEffect,
  cardTime,
  EVOLVE_COST,
  formSkill,
  impactRate,
  keptCards,
  preciseAt,
  ROUND_TICKS,
  skillTime,
  upkeep,
} from '../game/battle';
import { CARDS, FORMS, GAUNTLET, PLAYER_ATTRIBUTE } from '../game/content';
import type { Action, Battle, BattleEvent, Enemy, EnemyAction } from '../game/types';
import {
  actionDamage,
  describeEnemyAction,
  describeSelection,
  evoActive,
  previewAction,
  summarize,
  toAction,
} from './view';
import type { Part, Selection } from './view';

// 敌人区沿用第一章的战斗背景。
export const BACKDROP = {
  '--tl-backdrop': `url("${import.meta.env.BASE_URL}backgrounds/chapter-01-dusk-street-v1.webp")`,
} as CSSProperties;
const TICKS = Array.from({ length: ROUND_TICKS }, (_, i) => i + 1);
const PART_ICONS = {
  damage: Sword,
  shield: Shield,
  burn: Flame,
  impact: Hammer,
  boost: ChevronsUp,
  bond: Sparkles,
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

function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  return (
    <span className={`tl-bar tl-bar-${tone}`}>
      <i style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} />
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

function EnemyUnit({
  enemy,
  size,
  cursor,
  state,
  onTap,
}: {
  enemy: Enemy;
  size: number;
  cursor: number;
  state: 'idle' | 'option' | 'target';
  onTap: () => void;
}) {
  const dead = enemy.hp <= 0;
  const drop = useDrop(enemy.hp);
  const hidden = enemy.def.vanishAfter !== undefined && cursor > enemy.def.vanishAfter;
  return (
    <button
      type="button"
      className={`tl-enemy tl-enemy-${state}${dead ? ' is-dead' : ''}${hidden ? ' is-hidden' : ''}${enemy.broken ? ' is-broken' : ''}`}
      onClick={onTap}
      disabled={dead}
      aria-label={`${enemy.def.name}，生命 ${Math.max(0, enemy.hp)}/${enemy.def.hp}`}
    >
      <span key={drop?.id ?? 0} className={`tl-sprite${drop ? ' is-hit' : ''}`}>
        <Sprite id={enemy.def.id} size={size} />
        {drop && <b className="tl-float">－{drop.amount}</b>}
      </span>
      <span className="tl-enemy-name">
        {enemy.def.name}
        <AttributeLabel attribute={enemy.def.attribute} />
      </span>
      <Bar value={enemy.hp} max={enemy.def.hp} tone="hp" />
      <span className="tl-enemy-numbers">
        <span>
          <Heart size={10} aria-hidden="true" />
          {Math.max(0, enemy.hp)}
        </span>
        <span className="tl-poise" title="韧性">
          <Hammer size={10} aria-hidden="true" />
          {enemy.broken ? '破绽' : `${+enemy.poise.toFixed(1)}/${enemy.poiseMax}`}
        </span>
      </span>
      <span className="tl-statuses">
        {enemy.burn > 0 && (
          <b className="tl-status tl-status-burn">
            <Flame size={10} aria-hidden="true" />
            {enemy.burn}
          </b>
        )}
        {enemy.block > 0 && (
          <b className="tl-status tl-status-block">
            <Shield size={10} aria-hidden="true" />
            {enemy.block}
          </b>
        )}
        {enemy.strength > 0 && (
          <b className="tl-status tl-status-strength">
            <ChevronsUp size={10} aria-hidden="true" />
            {enemy.strength}
          </b>
        )}
        {enemy.guarding && !enemy.broken && <b className="tl-status">举盾</b>}
        {hidden && <b className="tl-status">隐身</b>}
      </span>
    </button>
  );
}

function ActionChip({
  enemy,
  action,
  active,
  onTap,
}: {
  enemy: Enemy;
  action: EnemyAction;
  active: boolean;
  onTap: () => void;
}) {
  const Icon = action.damage ? Sword : action.shield || action.guardAllies ? Shield : ChevronsUp;
  const label = action.damage
    ? actionDamage(enemy, action)
    : action.shield
      ? `${action.shield}`
      : action.strength
        ? `＋${action.strength}`
        : '';
  const span = action.chargeFrom ? action.at - action.chargeFrom + 1 : 1;
  return (
    <button
      type="button"
      className={`tl-chip tl-chip-${action.state}${action.damage ? ' is-attack' : ''}${active ? ' is-active' : ''}${span > 1 ? ' is-charge' : ''}`}
      style={{ gridColumn: `${action.at - span + 2} / span ${span}` }}
      onClick={onTap}
      aria-label={`${enemy.def.name} ${describeEnemyAction(enemy, action)}`}
    >
      <Icon size={12} aria-hidden="true" />
      <span>{label}</span>
      {action.swift && <sup>迅</sup>}
      {action.pierce && <sup>贯</sup>}
    </button>
  );
}

/** 视口高度：敌人立绘按可用高度取三档尺寸，矮屏不把主按钮挤出屏幕。 */
function useViewportHeight() {
  const [height, setHeight] = useState(() => window.innerHeight);
  useEffect(() => {
    const onResize = () => setHeight(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return height;
}

/** 从结算记录里挑出最多 limit 条：先留坏消息，再留好消息，顺序不变。 */
function pickEvents(events: BattleEvent[], limit: number) {
  if (events.length <= limit) return events;
  const keep = new Set<BattleEvent>();
  for (const tone of ['bad', 'good', 'info'] as const)
    for (const event of events) if (event.tone === tone && keep.size < limit) keep.add(event);
  return events.filter((event) => keep.has(event));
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
  const [inspect, setInspect] = useState<Inspect | null>(null);

  // 进入新回合后清掉上一回合的选择。
  useEffect(() => {
    setSelection(null);
    setInspect(null);
  }, [b.round]);

  const choice = selection ? describeSelection(b, selection) : null;
  const activeTarget =
    choice?.targets && choice.targets.length
      ? target !== null && choice.targets.includes(target)
        ? target
        : choice.targets[0]
      : undefined;
  const action = selection && choice?.playable ? toAction(selection, activeTarget) : null;
  const preview = action ? previewAction(b, action) : null;
  const endPreview = previewAction(b, { type: 'end' });
  const isGuard = !!choice?.effect && !!(choice.effect.shield || choice.effect.burnShield);
  const precise = !!choice && isGuard && choice.time > 0 && preciseAt(b, choice.landing);
  const kept = keptCards(b);
  const skill = formSkill(b);
  const form = FORMS[b.stage];
  const nextForm = FORMS[b.stage + 1];
  const fee = upkeep(b.stage);
  const willDegenerate = b.stage > 0 && b.bond + 1 < fee;
  const livingEnemies = b.enemies.filter((e) => e.hp > 0).length;
  const height = useViewportHeight();
  const playerDrop = useDrop(b.hp);
  const sizes = height >= 760 ? [148, 116, 88] : height >= 640 ? [108, 90, 74] : [80, 70, 58];
  const spriteSize = sizes[Math.min(b.enemies.length, 3) - 1];

  const commit = () => {
    if (!action) return;
    onAction(action);
    setSelection(null);
    setInspect(null);
  };
  const select = (next: Selection) => {
    setInspect(null);
    const same =
      selection?.kind === next.kind &&
      (next.kind !== 'card' || (selection.kind === 'card' && selection.uid === next.uid));
    // 第二次点同一张牌直接打出，省一次确认。
    if (same) commit();
    else setSelection(next);
  };
  const tapEnemy = (index: number) => {
    if (choice?.targets?.includes(index)) {
      if (index === activeTarget) commit();
      else setTarget(index);
      return;
    }
    setSelection(null);
    setInspect(inspect?.enemy === index && inspect.action === undefined ? null : { enemy: index });
  };

  const inspected = inspect ? b.enemies[inspect.enemy] : null;
  const inspectedAction =
    inspected && inspect?.action !== undefined ? inspected.actions[inspect.action] : null;
  const inspectedRate = inspected ? impactRate(PLAYER_ATTRIBUTE, inspected.def.attribute) : 1;
  // 说明条行数有限：矮屏少显示几条预览，并优先保留对玩家不利的结果。
  const roomy = height >= 640;
  const previewEvents = preview
    ? pickEvents(
        // 「进化为某某」已经写在标题里，不再重复一行。
        preview.events.filter((event) => event.text !== choice?.title),
        height >= 760 ? 3 : 2,
      )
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

      <section className="tl-field" aria-label="敌人" style={BACKDROP}>
        {b.enemies.map((enemy, index) => (
          <EnemyUnit
            key={index}
            enemy={enemy}
            size={spriteSize}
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

      <section className="tl-timeline" aria-label="时间轴">
        <div className="tl-track tl-track-head">
          <span className="tl-track-label">时刻</span>
          {TICKS.map((tick) => (
            <span
              key={tick}
              className={`tl-tick${tick <= b.cursor ? ' is-past' : ''}${tick > b.ticks ? ' is-locked' : ''}${
                choice && choice.time > 0 && tick > b.cursor && tick <= choice.landing
                  ? tick === choice.landing
                    ? ' is-landing'
                    : ' is-passing'
                  : ''
              }`}
            >
              {tick}
            </span>
          ))}
        </div>
        {b.enemies.map((enemy, index) =>
          enemy.hp > 0 ? (
            <div key={index} className="tl-track">
              <span className="tl-track-label">{enemy.def.name}</span>
              {enemy.actions.map((item, actionIndex) => (
                <ActionChip
                  key={actionIndex}
                  enemy={enemy}
                  action={item}
                  active={inspect?.enemy === index && inspect.action === actionIndex}
                  onTap={() => {
                    setSelection(null);
                    setInspect({ enemy: index, action: actionIndex });
                  }}
                />
              ))}
            </div>
          ) : null,
        )}
        <div className="tl-track tl-track-you">
          <span className="tl-track-label">你</span>
          <span
            className="tl-you-done"
            style={{ gridColumn: `2 / span ${Math.max(1, b.cursor)}`, opacity: b.cursor ? 1 : 0 }}
          />
          {choice && choice.time > 0 && choice.landing <= ROUND_TICKS && (
            <span
              className={`tl-you-next${choice.playable ? '' : ' is-blocked'}`}
              style={{ gridColumn: `${b.cursor + 2} / span ${choice.time}` }}
            >
              {precise ? '精准' : `＋${choice.time}`}
            </span>
          )}
          {b.ticks < ROUND_TICKS && (
            <span className="tl-you-locked" style={{ gridColumn: `${ROUND_TICKS + 1}` }}>
              疲劳
            </span>
          )}
        </div>
      </section>

      <section className="tl-partner" aria-label="搭档">
        <span
          key={`${form.id}-${playerDrop?.id ?? 0}`}
          className={`tl-sprite${playerDrop ? ' is-hit' : ''}${b.stage > 0 ? ' is-evolved' : ''}`}
        >
          <Sprite id={form.id} size={height >= 640 ? 76 : 52} />
          {playerDrop && <b className="tl-float">－{playerDrop.amount}</b>}
        </span>
        <div className="tl-partner-main">
          <span className="tl-partner-name">
            {form.name}
            <AttributeLabel attribute={PLAYER_ATTRIBUTE} />
            {b.block > 0 && (
              <b className="tl-status tl-status-block">
                <Shield size={10} aria-hidden="true" />
                {b.block}
              </b>
            )}
          </span>
          <span className="tl-hp-row">
            <Bar value={b.hp} max={b.maxHp} tone="hp" />
            <em>
              {b.hp}/{b.maxHp}
            </em>
          </span>
          <span className="tl-bond" aria-label={`羁绊 ${b.bond}，上限 ${BOND_CAP}`}>
            <Sparkles size={11} aria-hidden="true" />
            {Array.from({ length: BOND_CAP }, (_, i) => (
              <i key={i} className={i < b.bond ? 'is-on' : ''} />
            ))}
          </span>
          {b.stage > 0 && (
            <span className={`tl-upkeep${willDegenerate ? ' is-warning' : ''}`}>
              {willDegenerate ? '下回合退化' : `维持 ${fee}／回合`}
            </span>
          )}
        </div>
        <div className="tl-partner-actions">
          {nextForm && b.stage < b.maxStage && (
            <button
              type="button"
              className={`tl-evolve${selection?.kind === 'evolve' ? ' is-selected' : ''}`}
              disabled={!canEvolve(b)}
              onClick={() => select({ kind: 'evolve' })}
            >
              <strong>进化</strong>
              <small>
                <Sparkles size={10} aria-hidden="true" />
                {EVOLVE_COST}
              </small>
            </button>
          )}
          {skill && (
            <button
              type="button"
              className={`tl-skill${selection?.kind === 'skill' ? ' is-selected' : ''}`}
              disabled={b.skillUsed || b.cursor + skillTime(b) > b.ticks}
              onClick={() => select({ kind: 'skill' })}
            >
              <strong>{skill.name}</strong>
              <small>{b.skillUsed ? '已用' : b.skillFree ? '免费' : `耗时 ${skillTime(b)}`}</small>
            </button>
          )}
        </div>
      </section>

      <section className="tl-info" aria-live="polite">
        {choice ? (
          <>
            <p className="tl-info-title">
              <strong>{choice.title}</strong>
              {choice.time > 0 && <span>→ 时刻 {choice.landing}</span>}
              {precise && <b>精准</b>}
            </p>
            {(roomy || !previewEvents.length) && <p className="tl-info-text">{choice.text}</p>}
            {!choice.playable ? (
              <p className="tl-info-warning">
                {choice.targets && !choice.targets.length ? '没有可选目标' : '时间不够'}
              </p>
            ) : (
              previewEvents.length > 0 && (
                <ul className="tl-events">
                  {previewEvents.map((event, index) => (
                    <li key={index} className={`is-${event.tone}`}>
                      {event.text}
                    </li>
                  ))}
                </ul>
              )
            )}
          </>
        ) : inspected ? (
          <>
            <p className="tl-info-title">
              <strong>{inspected.def.name}</strong>
              {!inspectedAction && (
                <span>
                  {ATTRIBUTE_NAMES[inspected.def.attribute]}
                  {inspectedRate !== 1 && ` · 冲击×${inspectedRate}`}
                </span>
              )}
            </p>
            <p className="tl-info-text">
              {inspectedAction
                ? describeEnemyAction(inspected, inspectedAction)
                : inspected.def.trait}
            </p>
          </>
        ) : b.events.length ? (
          <ul className="tl-events is-log">
            {b.events.slice(-3).map((event, index) => (
              <li key={`${b.round}-${b.cursor}-${index}`} className={`is-${event.tone}`}>
                {event.text}
              </li>
            ))}
          </ul>
        ) : (
          // 只在一局的第一回合提示一次操作方式，其余时候留白。
          stageIndex === 0 &&
          b.round === 1 &&
          b.cursor === 0 && <p className="tl-info-hint">点牌预览，再点一次打出</p>
        )}
      </section>

      <section className="tl-hand" aria-label="手牌">
        {b.hand.map((card) => {
          const def = CARDS[card.id];
          const time = cardTime(b, card.id);
          const selected = selection?.kind === 'card' && selection.uid === card.uid;
          const tooSlow = b.cursor + time > b.ticks;
          return (
            <button
              key={card.uid}
              type="button"
              className={`tl-card tl-card-${def.kind}${selected ? ' is-selected' : ''}${tooSlow ? ' is-slow' : ''}`}
              onClick={() => select({ kind: 'card', uid: card.uid })}
            >
              <span className="tl-card-time" aria-label={`耗时 ${time}`}>
                {time}
              </span>
              <strong>{def.name}</strong>
              <Parts parts={summarize(b, cardEffect(b, card.id))} />
              {def.evo && (
                <i className={`tl-card-evo${evoActive(b, card.id) ? ' is-on' : ''}`}>
                  {['', 'Ⅱ', 'Ⅲ', 'Ⅳ'][def.evo.stage]}
                </i>
              )}
              {kept.includes(card) && !selected && <em>保留</em>}
            </button>
          );
        })}
        {!b.hand.length && <p className="tl-hand-empty">手牌已打完</p>}
      </section>

      <footer className="tl-bottom">
        {selection ? (
          <>
            <button type="button" className="tl-button" onClick={() => setSelection(null)}>
              取消
            </button>
            <button
              type="button"
              className="tl-button tl-button-primary"
              disabled={!action}
              onClick={commit}
            >
              {selection.kind === 'evolve'
                ? '确认进化'
                : choice?.targets && livingEnemies > 1 && activeTarget !== undefined
                  ? `打出 → ${b.enemies[activeTarget].def.name}`
                  : '打出'}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="tl-button tl-button-end"
            onClick={() => onAction({ type: 'end' })}
          >
            <span>结束回合</span>
            {endPreview?.outcome === 'lost' ? (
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
