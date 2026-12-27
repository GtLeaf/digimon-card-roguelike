// 时间轴：第一列是名字，其余六列对应六个时刻。
// 自上而下为时刻、每个敌人的行动、你已花掉的时间与符印；妖狐兽多一行下回合，方便提前布置。
import { ChevronsUp, Shield, Sword } from 'lucide-react';
import { ROUND_TICKS, STEP_RATE } from '../game/battle';
import type { Battle, Enemy, EnemyAction, EnemyActionDef, Seal } from '../game/types';
import { actionDamage, actsAt, describeEnemyAction, nextDamageAt } from './view';
import type { Choice } from './view';

const TICKS = Array.from({ length: ROUND_TICKS }, (_, i) => i + 1);

/** 敌方行动的图标与数字。 */
export function ActionLabel({ enemy, action }: { enemy: Enemy; action: EnemyActionDef }) {
  const Icon = action.damage ? Sword : action.shield || action.guardAllies ? Shield : ChevronsUp;
  return (
    <>
      <Icon size={12} aria-hidden="true" />
      <span>
        {action.damage
          ? actionDamage(enemy, action)
          : action.shield || (action.strength ? `＋${action.strength}` : '')}
      </span>
      {action.swift && <sup>迅</sup>}
    </>
  );
}

function ActionChip({
  enemy,
  action,
  next,
  active,
  onTap,
}: {
  enemy: Enemy;
  action: EnemyAction;
  /** 选中的牌打出后，这个行动会变成什么样。 */
  next?: EnemyAction;
  active: boolean;
  onTap: () => void;
}) {
  // 被推出时间轴的行动直接消失；预览里会消失或被打断的先划掉。
  if (action.at > ROUND_TICKS) return null;
  const pending = action.state === 'pending';
  const lost = pending && next?.state === 'cancelled';
  const at = pending && next && !lost ? next.at : action.at;
  const moved = at !== action.at;
  const from = (moved ? next!.chargeFrom : action.chargeFrom) ?? at;
  const span = at - from + 1;
  const state = lost ? 'cancelled' : action.state;
  return (
    <button
      type="button"
      className={`tl-chip tl-chip-${state}${action.damage ? ' is-attack' : ''}${active ? ' is-active' : ''}${span > 1 ? ' is-charge' : ''}${moved ? ' is-moved' : ''}`}
      style={{ gridColumn: `${from + 1} / span ${span}` }}
      onClick={onTap}
      aria-label={`${enemy.def.name} ${describeEnemyAction(enemy, action)}`}
    >
      <ActionLabel enemy={enemy} action={action} />
    </button>
  );
}

/** 某一格里的符印，数字是会造成的伤害；那一刻有敌人行动时实心，伤害已按踩中翻倍。 */
function SealMark({ seals, stepped, ghost }: { seals: Seal[]; stepped: boolean; ghost: boolean }) {
  const power = seals.reduce((total, seal) => total + seal.power, 0);
  return (
    <b className={`tl-seal${stepped ? ' is-stepped' : ''}${ghost ? ' is-ghost' : ''}`}>
      {stepped ? power * STEP_RATE : power}
      {seals.some((seal) => seal.delay) && '»'}
    </b>
  );
}

export function Timeline({
  battle: b,
  choice,
  precise,
  after,
  planned,
  pickedTick,
  active,
  onInspect,
  onPickTick,
}: {
  battle: Battle;
  choice: Choice | null;
  /** 选中的护盾牌会触发精准防御。 */
  precise: boolean;
  /** 选中的牌打出后的战斗状态。 */
  after: Battle | null;
  /** 选中的牌将要放下的符印。 */
  planned: Seal[];
  /** 正在挑选符印时刻时为当前选中的时刻。 */
  pickedTick?: number;
  active: { enemy: number; action?: number } | null;
  onInspect: (enemy: number, action: number) => void;
  onPickTick: (at: number) => void;
}) {
  const landing = choice?.landing ?? b.cursor;
  /** 某一格的符印；将要放下的与已有的合并显示，虚线表示还没放。 */
  const marks = (round: number, at: number) => {
    const here = (seal: Seal) => seal.round === round && seal.at === at;
    const coming = planned.filter(here);
    const seals = [...b.seals.filter(here), ...coming];
    if (!seals.length) return null;
    return <SealMark seals={seals} stepped={actsAt(b, round, at)} ghost={coming.length > 0} />;
  };
  return (
    <section className="tl-timeline" aria-label="时间轴">
      <div className="tl-track tl-track-head">
        <span className="tl-track-label">时刻</span>
        {TICKS.map((tick) => (
          <span
            key={tick}
            className={`tl-tick${tick <= b.cursor ? ' is-past' : ''}${
              tick > b.cursor && tick <= landing
                ? tick === landing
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
            {enemy.actions.map((action, actionIndex) => (
              <ActionChip
                key={actionIndex}
                enemy={enemy}
                action={action}
                next={after?.enemies[index].actions[actionIndex]}
                active={active?.enemy === index && active.action === actionIndex}
                onTap={() => onInspect(index, actionIndex)}
              />
            ))}
          </div>
        ) : null,
      )}
      <div className="tl-track tl-track-you">
        <span className="tl-track-label">你</span>
        {b.cursor > 0 && (
          <span className="tl-you-done" style={{ gridColumn: `2 / span ${b.cursor}` }} />
        )}
        {choice && choice.time > 0 && landing <= ROUND_TICKS && (
          <span
            className={`tl-you-next${choice.playable ? '' : ' is-blocked'}`}
            style={{ gridColumn: `${b.cursor + 2} / span ${choice.time}` }}
          >
            {precise ? '精准' : `＋${choice.time}`}
          </span>
        )}
        {TICKS.map((tick) => (
          <span key={tick} className="tl-cell" style={{ gridColumn: tick + 1 }}>
            {marks(b.round, tick)}
          </span>
        ))}
      </div>
      {b.partner === 'renamon' && (
        <div className="tl-track tl-track-next">
          <span className="tl-track-label">下回合</span>
          {TICKS.map((tick) => {
            const damage = nextDamageAt(b, tick);
            const seal = marks(b.round + 1, tick);
            return (
              <span key={tick} className="tl-cell" style={{ gridColumn: tick + 1 }}>
                {damage > 0 ? (
                  <i className="is-attack">{damage}</i>
                ) : (
                  !seal && actsAt(b, b.round + 1, tick) && <i>·</i>
                )}
                {seal}
              </span>
            );
          })}
        </div>
      )}
      {pickedTick !== undefined && (
        <div className="tl-pick" role="group" aria-label="符印放在哪一刻">
          {TICKS.map((tick) => (
            <button
              key={tick}
              type="button"
              className={tick === pickedTick ? 'is-on' : ''}
              style={{ gridColumn: tick + 1 }}
              aria-label={`${tick <= landing ? '下回合' : ''}时刻 ${tick}`}
              aria-pressed={tick === pickedTick}
              onClick={() => onPickTick(tick)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
