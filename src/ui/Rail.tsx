// 刷卡轨道：六格时间。上面是敌人会在哪一刻做什么，下面是你花掉的时间与符印。
// 黄色方块就是时间，和卡面左上角的方块一一对应。空着的格子不画框，只有会发生的事才显眼。
import { Fragment } from 'react';
import type { CSSProperties } from 'react';
import { ROUND_TICKS, STEP_RATE } from '../game/battle';
import { PARTNERS } from '../game/content';
import type { Battle, Enemy, EnemyAction, EnemyActionDef, Seal } from '../game/types';
import { Head, Pips } from './Card';
import { Icon } from './icons';
import type { IconName } from './icons';
import { actionDamage, actsAt, describeEnemyAction, nextDamageAt, sealTiming } from './view';
import type { Choice } from './view';
import { t } from '../lang';

const TICKS = Array.from({ length: ROUND_TICKS }, (_, i) => i + 1);

/** 本回合打出过的牌占了哪几格。只用于显示，刷新页面后不保留。 */
export interface Trail {
  from: number;
  to: number;
  icon: IconName;
}

export const actionIcon = (action: EnemyActionDef): IconName =>
  action.damage
    ? 'sword'
    : action.heal
      ? 'heal'
      : action.shield || action.guardAllies
        ? 'shield'
        : action.unbond
          ? 'spark'
          : 'up';
/** 不是攻击的行动，轨道上写的数字。 */
export const actionAmount = ({ heal, shield, unbond, strength }: EnemyActionDef) =>
  heal ? `＋${heal}` : shield || (unbond ? `－${unbond}` : strength ? `＋${strength}` : '');

function Token({
  enemy,
  action,
  next,
  lost,
  urgent,
  active,
  onTap,
}: {
  enemy: Enemy;
  action: EnemyAction;
  /** 选中的牌打出后，这个行动会变成什么样。 */
  next?: EnemyAction;
  /** 选中的牌打出后，这次攻击会让你失去的生命，dodge 为躲开；还轮不到它时为 undefined。 */
  lost?: number | 'dodge';
  urgent: boolean;
  active: boolean;
  onTap: () => void;
}) {
  // 被推出时间轴的行动直接消失；预览里会消失或被打断的先划掉。
  if (action.at > ROUND_TICKS) return null;
  const pending = action.state === 'pending';
  const cancelled = action.state === 'cancelled' || (pending && next?.state === 'cancelled');
  const at = pending && next && !cancelled ? next.at : action.at;
  const moved = at !== action.at;
  const from = (moved ? next!.chargeFrom : action.chargeFrom) ?? at;
  const span = at - from + 1;
  const state = cancelled
    ? 'is-cancelled'
    : !pending
      ? 'is-done'
      : lost === undefined
        ? ''
        : lost && lost !== 'dodge'
          ? 'is-hurt'
          : 'is-blocked';
  return (
    <button
      type="button"
      className={`tl-token ${action.damage ? 'is-attack' : 'is-buff'} ${state}${span > 1 ? ' is-charge' : ''}${moved ? ' is-moved' : ''}${urgent ? ' is-urgent' : ''}${active ? ' is-active' : ''}`}
      style={{ gridColumn: `${from + 1} / span ${span}`, '--span': span } as CSSProperties}
      onClick={onTap}
      aria-label={`${enemy.def.name} ${t('时刻', 'step')} ${action.at} ${describeEnemyAction(enemy, action)}`}
    >
      <span>
        {state === 'is-blocked' ? (
          <>
            <Icon name={lost ? 'ghost' : 'shield'} />
            {lost ? t('躲', 'Dodge') : t('挡', 'Block')}
          </>
        ) : (
          <>
            <Icon name={actionIcon(action)} />
            {action.damage
              ? state === 'is-hurt'
                ? `－${lost}`
                : actionDamage(enemy, action)
              : actionAmount(action)}
          </>
        )}
        {action.swift && <sup>{t('迅', 'Q')}</sup>}
      </span>
    </button>
  );
}

/** 某一格里的符印，数字是会造成的伤害；那一刻有敌人行动时发亮，伤害已按踩中翻倍。 */
function SealMark({
  seals,
  stepped,
  ghost,
  firing,
  moved,
}: {
  seals: Seal[];
  stepped: boolean;
  ghost: boolean;
  /** 选中的这一步会让它触发。 */
  firing: boolean;
  /** 选中的这一步会让它跟着敌人挪过来。 */
  moved: boolean;
}) {
  const power = seals.reduce((total, seal) => total + seal.power, 0);
  return (
    <b
      className={`tl-seal${stepped ? ' is-stepped' : ''}${ghost ? ' is-ghost' : ''}${firing ? ' is-firing' : ''}${moved ? ' is-moved' : ''}`}
    >
      {seals.some((seal) => seal.hunt) && <Icon name="fox" size={12} />}
      {stepped ? power * STEP_RATE : power}
      {seals.some((seal) => seal.delay) && '»'}
    </b>
  );
}

export function Rail({
  battle: b,
  rows,
  slim,
  choice,
  choiceIcon,
  after,
  results,
  planned,
  firing,
  pickedTick,
  trail,
  active,
  onInspect,
  onSeal,
  onPickTick,
}: {
  battle: Battle;
  /** 哪些敌人占一行。 */
  rows: boolean[];
  /** 两个敌人合占一行的高度。 */
  slim: boolean;
  choice: Choice | null;
  choiceIcon: IconName;
  /** 选中的牌打出后的战斗状态。 */
  after: Battle | null;
  /** 选中的牌打出后，途中每次攻击造成的失血。 */
  results: Map<string, number | 'dodge'>;
  /** 选中的牌将要放下的符印。 */
  planned: Seal[];
  /** 已经放下的符印会不会因为选中的这一步触发。 */
  firing: (seal: Seal) => boolean;
  /** 正在挑选符印时刻时为当前选中的时刻。 */
  pickedTick?: number;
  trail: Trail[];
  active: { enemy: number; action?: number } | null;
  onInspect: (enemy: number, action: number) => void;
  /** 点了某一格放好的符印。 */
  onSeal: (round: number, at: number) => void;
  onPickTick: (at: number) => void;
}) {
  const landing = choice?.landing ?? b.cursor;
  const upcoming = b.enemies
    .filter((e) => e.hp > 0)
    .flatMap((e) => e.actions.filter((a) => a.state === 'pending' && a.damage).map((a) => a.at));
  const soonest = Math.min(...upcoming);
  /** 放好的符印；会跟着敌人走的，选中一张牌时画在走过去之后的位置。 */
  const settled = b.seals.map((seal) => {
    const next = seal.hunt && seal.uid ? after?.seals.find((s) => s.uid === seal.uid) : undefined;
    return { seal: next ?? seal, from: seal };
  });
  /** 某一格的符印；将要放下的与已有的合并显示，虚线表示还没放。 */
  const marks = (round: number, at: number) => {
    const here = (seal: Seal) => seal.round === round && seal.at === at;
    const coming = planned.filter(here);
    const placed = settled.filter(({ seal }) => here(seal));
    const seals = [...placed.map(({ seal }) => seal), ...coming];
    if (!seals.length) return null;
    const moved = placed.some(({ seal, from }) => seal.at !== from.at);
    return (
      <button
        type="button"
        className="tl-mark"
        style={{ gridColumn: at + 1 }}
        aria-label={sealTiming(b, seals)}
        onClick={() => onSeal(round, placed[0]?.from.at ?? at)}
      >
        <SealMark
          seals={seals}
          stepped={actsAt(moved ? after! : b, round, at)}
          ghost={coming.length > 0}
          firing={placed.some(({ from }) => firing(from))}
          moved={moved}
        />
      </button>
    );
  };
  const lanes = slim && rows.filter(Boolean).length > 1;
  return (
    <section
      className={`tl-rail${lanes ? ' is-lanes' : ''}`}
      aria-label={t('时间轴', 'Timeline')}
      style={{ '--at': b.cursor } as CSSProperties}
    >
      <span className="tl-past" aria-hidden="true" />
      {b.enemies.map((enemy, index) =>
        rows[index] ? (
          <div key={index} className={`tl-row-foe${enemy.hp > 0 ? '' : ' is-gone'}`}>
            <Head id={enemy.def.id} size={lanes ? 18 : 28} />
            {enemy.actions.map((action, actionIndex) => (
              <Token
                key={actionIndex}
                enemy={enemy}
                action={action}
                next={after?.enemies[index].actions[actionIndex]}
                lost={results.get(`${index}-${actionIndex}`)}
                urgent={!choice && action.at === soonest && action.state === 'pending'}
                active={active?.enemy === index && active.action === actionIndex}
                onTap={() => onInspect(index, actionIndex)}
              />
            ))}
          </div>
        ) : null,
      )}
      <div className="tl-row-you">
        <Pips time={1} label={t('你的时间', 'Your time')} />
        {b.ice && (
          <span
            className="tl-ice"
            style={{ gridColumn: b.ice + 1 }}
            aria-label={t(`时刻 ${b.ice} 结冰`, `Step ${b.ice} is frozen`)}
          >
            {t('冰', 'Ice')}
          </span>
        )}
        {TICKS.map((tick) => (
          <small key={tick} style={{ gridColumn: tick + 1 }}>
            {tick}
          </small>
        ))}
        {trail
          .filter((play) => play.to <= b.cursor)
          .map((play) => (
            <span
              key={play.from}
              className="tl-played"
              style={{ gridColumn: `${play.from + 1} / ${play.to + 2}` }}
            >
              <Icon name={play.icon} />
            </span>
          ))}
        {choice && choice.time > 0 && landing <= ROUND_TICKS && (
          <span
            key={`${b.cursor}-${landing}`}
            className={`tl-swipe${choice.playable ? '' : ' is-blocked'}`}
            style={{ gridColumn: `${b.cursor + 2} / span ${choice.time}` }}
          >
            {Array.from({ length: choice.time }, (_, i) => (
              <b key={i}>{i === choice.time - 1 && <Icon name={choiceIcon} size={14} />}</b>
            ))}
          </span>
        )}
        {TICKS.map((tick) => (
          <Fragment key={tick}>{marks(b.round, tick)}</Fragment>
        ))}
      </div>
      {/* 会用符印的搭档才要看下一轮：符印能放到那里去。 */}
      {PARTNERS[b.partner].abilities.includes('seal') && (
        <div className="tl-row-next">
          <span>{t('下轮', 'Next')}</span>
          {TICKS.map((tick) => {
            const damage = nextDamageAt(b, tick);
            const seal = marks(b.round + 1, tick);
            const acts = actsAt(b, b.round + 1, tick);
            return (
              (seal || acts) && (
                <span key={tick} style={{ gridColumn: tick + 1 }}>
                  {damage > 0 ? <b>{damage}</b> : !seal && '·'}
                  {seal}
                </span>
              )
            );
          })}
        </div>
      )}
      <span className="tl-playhead" aria-hidden="true" />
      {pickedTick !== undefined && (
        <div
          className="tl-pick"
          role="group"
          aria-label={t('符印放在哪一刻', 'Where to place the Seal')}
        >
          {TICKS.map((tick) => (
            <button
              key={tick}
              type="button"
              data-tick={tick}
              className={tick === pickedTick ? 'is-on' : ''}
              style={{ gridColumn: tick + 1 }}
              aria-label={t(
                `${tick <= landing ? '下回合' : ''}时刻 ${tick}`,
                `Step ${tick}${tick <= landing ? ' next turn' : ''}`,
              )}
              aria-pressed={tick === pickedTick}
              onClick={() => onPickTick(tick)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
