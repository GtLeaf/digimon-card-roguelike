// 进化条件：选路线之前，两条路线各一枚小牌，做满就亮起来。
import { FORM_NAMES, PARTNERS, ROUTES } from '../game/content';
import type { Goal } from '../game/content';
import { growth } from '../game/session';
import type { BattleStats, PartnerId, RouteId } from '../game/types';
import { Head } from './Card';
import { Icon } from './icons';
import type { IconName } from './icons';

const GOAL_ICONS: Record<Goal['stat'], IconName> = {
  precise: 'shield',
  burnCards: 'flame',
  sealCards: 'seal',
  delayCards: 'delay',
};

/** 一条路线的条件：图标加圆点，做到几次亮几颗。 */
export function GoalMeter({ id, done }: { id: RouteId; done: number }) {
  const { stat, count, text } = ROUTES[id].goal;
  return (
    <span
      className={`tl-meter is-${stat}`}
      role="img"
      aria-label={`${text(count)}，${done}/${count}`}
    >
      <Icon name={GOAL_ICONS[stat]} />
      {Array.from({ length: count }, (_, i) => (
        <i key={i} className={i < done ? 'is-on' : ''} />
      ))}
    </span>
  );
}

export function Goals({
  partner,
  records,
  now,
  active,
  onTap,
}: {
  partner: PartnerId;
  /** 之前打完的几场。 */
  records: BattleStats[];
  /** 正在打的这一场。 */
  now?: BattleStats;
  active?: RouteId | null;
  onTap: (id: RouteId) => void;
}) {
  return (
    <span className="tl-goals" role="group" aria-label="进化条件">
      {PARTNERS[partner].routes.map((id) => {
        const { goal, forms } = ROUTES[id];
        const done = growth(records, id, now);
        return (
          <button
            key={id}
            type="button"
            className={`tl-goal${done >= goal.count ? ' is-full' : ''}${active === id ? ' is-active' : ''}`}
            aria-label={`${FORM_NAMES[forms[0]]}：${goal.text(goal.count)}，${done}/${goal.count}`}
            onClick={() => onTap(id)}
          >
            <Head id={forms[0]} size={20} />
            <GoalMeter id={id} done={done} />
          </button>
        );
      })}
    </span>
  );
}

/** 点开一枚小牌时，说明屏上的那一行。 */
export function GoalText({ id, done }: { id: RouteId; done: number }) {
  const { goal, forms } = ROUTES[id];
  return (
    <p>
      <strong>{FORM_NAMES[forms[0]]}</strong>
      <span>
        {goal.text(goal.count)}{' '}
        <b className="tl-chip">
          {done}/{goal.count}
        </b>
      </span>
    </p>
  );
}
