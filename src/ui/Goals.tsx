// 进化条件：选路线之前，两条路线各一枚小牌，做满就亮起来。
// 途中一直看得到；战斗中只在有进展时冒出来一下，点着「进化」时也能看。
import { useEffect, useRef, useState } from 'react';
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

/** 一条路线的条件：图标加圆点，做到几次亮几颗。fresh 时刚亮的那一颗会跳一下。 */
export function GoalMeter({ id, done, fresh }: { id: RouteId; done: number; fresh?: boolean }) {
  const { stat, count, text } = ROUTES[id].goal;
  return (
    <span
      className={`tl-meter is-${stat}`}
      role="img"
      aria-label={`${text(count)}，${done}/${count}`}
    >
      <Icon name={GOAL_ICONS[stat]} />
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          className={i < done ? `is-on${fresh && i === done - 1 ? ' is-fresh' : ''}` : ''}
        />
      ))}
    </span>
  );
}

const faceOf = (id: RouteId, done: number, fresh = false) => {
  const { goal, forms } = ROUTES[id];
  return {
    className: `tl-goal${done >= goal.count ? ' is-full' : ''}`,
    'aria-label': `${FORM_NAMES[forms[0]]}：${goal.text(goal.count)}，${done}/${goal.count}`,
    children: (
      <>
        <Head id={forms[0]} size={20} />
        <GoalMeter id={id} done={done} fresh={fresh} />
      </>
    ),
  };
};

export function Goals({
  partner,
  records,
  active,
  onTap,
}: {
  partner: PartnerId;
  /** 打完的几场。 */
  records: BattleStats[];
  active: RouteId | null;
  onTap: (id: RouteId) => void;
}) {
  return (
    <span className="tl-goals" role="group" aria-label="进化条件">
      {PARTNERS[partner].routes.map((id) => {
        const { className, ...face } = faceOf(id, growth(records, id));
        return (
          <button
            key={id}
            type="button"
            className={`${className}${active === id ? ' is-active' : ''}`}
            onClick={() => onTap(id)}
            {...face}
          />
        );
      })}
    </span>
  );
}

/** 有进展时留在画面上多久，毫秒。 */
const POP_MS = 1800;
/** 战斗中的进化条件：哪一条有进展，就在搭档旁边亮一下；open 时两条都摆出来。 */
export function GoalPop({
  partner,
  records,
  now,
  open,
}: {
  partner: PartnerId;
  records: BattleStats[];
  /** 正在打的这一场。 */
  now: BattleStats;
  open: boolean;
}) {
  const { routes } = PARTNERS[partner];
  const counts = routes.map((id) => growth(records, id, now)).join();
  const last = useRef(counts);
  const [risen, setRisen] = useState<RouteId[]>([]);
  useEffect(() => {
    const before = last.current.split(',').map(Number);
    last.current = counts;
    const grown = counts.split(',').map(Number);
    const fresh = routes.filter((_, i) => grown[i] > before[i]);
    if (!fresh.length) return;
    setRisen(fresh);
    const timer = setTimeout(() => setRisen([]), POP_MS);
    return () => clearTimeout(timer);
  }, [counts, routes]);
  const shown = open ? routes : risen;
  if (!shown.length) return null;
  return (
    <span className="tl-goals is-pop" role="group" aria-label="进化条件">
      {shown.map((id) => (
        <span key={id} role="img" {...faceOf(id, growth(records, id, now), risen.includes(id))} />
      ))}
    </span>
  );
}

/** 点开一枚小牌时写的说明。 */
export function GoalText({ id, done }: { id: RouteId; done: number }) {
  const { goal, forms } = ROUTES[id];
  return (
    <>
      <span>{FORM_NAMES[forms[0]]}</span>
      <span>
        {goal.text(goal.count)}{' '}
        <b className="tl-chip">
          {done}/{goal.count}
        </b>
      </span>
    </>
  );
}
