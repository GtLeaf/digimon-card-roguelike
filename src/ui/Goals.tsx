// 进化条件：选路线之前，有条件的路线各一枚小牌，做满就亮起来。
// 途中一直看得到，点开是进化图；战斗中只在有进展时冒出来一下，点着「进化」时也能看。
import { useEffect, useMemo, useRef, useState } from 'react';
import { FORM_NAMES, nextRoutes, ROUTES } from '../game/content';
import { growth } from '../game/session';
import type { CSSProperties } from 'react';
import type { BattleStats, Goal, PartnerId, RouteId } from '../game/types';
import { Head } from './Card';
import { Icon } from './icons';
import type { IconName } from './icons';
import { playSound } from './sound';
import { COMMA, t } from '../lang';

export const GOAL_ICONS: Record<Goal['stat'], IconName> = {
  precise: 'shield',
  burnCards: 'flame',
  sealCards: 'seal',
  delayCards: 'delay',
  bloodCards: 'bite',
  cancelled: 'close',
  spent: 'charge',
  rushBond: 'spark',
};
/** 接下来能选的路线里有条件的几条；隐藏的不提。 */
const goalsAhead = (partner: PartnerId, route: RouteId | null) =>
  nextRoutes(partner, route).filter((id) => ROUTES[id].goal && !ROUTES[id].secret);
/** 圆点最多画这么多颗，再多就写数字。 */
const MAX_DOTS = 6;

/** 一条路线的条件：图标加圆点，做到几次亮几颗。fresh 时刚亮的那一颗会跳一下。 */
export function GoalMeter({ id, done, fresh }: { id: RouteId; done: number; fresh?: boolean }) {
  const { stat, count, text } = ROUTES[id].goal!;
  return (
    <span
      className={`tl-meter is-${stat}`}
      role="img"
      aria-label={`${text(count)}${COMMA}${done}/${count}`}
    >
      <Icon name={GOAL_ICONS[stat]} />
      {count > MAX_DOTS ? (
        <b>
          {done}/{count}
        </b>
      ) : (
        Array.from({ length: count }, (_, i) => (
          <i
            key={i}
            className={i < done ? `is-on${fresh && i === done - 1 ? ' is-fresh' : ''}` : ''}
          />
        ))
      )}
    </span>
  );
}

/** 进化图上的条件：写成一句话，下沿分成几段，做到一次亮一段；次数多的画成一整条。没在途中就不给 done。 */
export function GoalBar({ id, done }: { id: RouteId; done?: number }) {
  const { stat, count, text } = ROUTES[id].goal!;
  return (
    <span
      className={`tl-need${done === count ? ' is-full' : ''}`}
      role="img"
      aria-label={done === undefined ? text(count) : `${text(count)}${COMMA}${done}/${count}`}
    >
      <span>
        <Icon name={GOAL_ICONS[stat]} />
        {text(count)}
      </span>
      <span>
        {count > MAX_DOTS ? (
          <i style={{ '--done': `${((done ?? 0) / count) * 100}%` } as CSSProperties} />
        ) : (
          Array.from({ length: count }, (_, i) => (
            <i key={i} className={i < (done ?? 0) ? 'is-on' : ''} />
          ))
        )}
      </span>
    </span>
  );
}

function GoalChip({ id, done, fresh }: { id: RouteId; done: number; fresh?: boolean }) {
  const { forms } = ROUTES[id];
  const goal = ROUTES[id].goal!;
  return (
    <span
      className={`tl-goal${done >= goal.count ? ' is-full' : ''}`}
      role="img"
      aria-label={`${FORM_NAMES[forms[0]]}${t('：', ': ')}${goal.text(goal.count)}${COMMA}${done}/${goal.count}`}
    >
      <Head id={forms[0]} size={20} />
      <GoalMeter id={id} done={done} fresh={fresh} />
    </span>
  );
}

export function Goals({
  partner,
  route,
  records,
  onOpen,
}: {
  partner: PartnerId;
  /** 走到哪一段了。 */
  route: RouteId | null;
  /** 打完的几场。 */
  records: BattleStats[];
  /** 打开进化图。 */
  onOpen: () => void;
}) {
  const routes = goalsAhead(partner, route);
  if (!routes.length) return null;
  return (
    <button type="button" className="tl-goals" onClick={onOpen}>
      {routes.map((id) => (
        <GoalChip key={id} id={id} done={growth(records, id)} />
      ))}
    </button>
  );
}

/** 有进展时留在画面上多久，毫秒。 */
const POP_MS = 1800;
/** 战斗中的进化条件：哪一条有进展，就在搭档旁边亮一下；open 时全都摆出来。 */
export function GoalPop({
  partner,
  route,
  records,
  now,
  open,
}: {
  partner: PartnerId;
  route: RouteId | null;
  records: BattleStats[];
  /** 正在打的这一场。 */
  now: BattleStats;
  open: boolean;
}) {
  const routes = useMemo(() => goalsAhead(partner, route), [partner, route]);
  const counts = routes.map((id) => growth(records, id, now)).join();
  const last = useRef(counts);
  const [risen, setRisen] = useState<RouteId[]>([]);
  useEffect(() => {
    const before = last.current.split(',').map(Number);
    last.current = counts;
    const grown = counts.split(',').map(Number);
    const fresh = routes.filter((_, i) => grown[i] > before[i]);
    if (!fresh.length) return;
    if (routes.some((id, i) => grown[i] > before[i] && grown[i] === ROUTES[id].goal!.count))
      playSound('unlock', 1, 120);
    setRisen(fresh);
    const timer = setTimeout(() => setRisen([]), POP_MS);
    return () => clearTimeout(timer);
  }, [counts, routes]);
  const shown = open ? routes : risen;
  if (!shown.length) return null;
  return (
    <span className="tl-goals is-pop" role="group" aria-label={t('进化条件', 'Evolution goals')}>
      {shown.map((id) => (
        <GoalChip key={id} id={id} done={growth(records, id, now)} fresh={risen.includes(id)} />
      ))}
    </span>
  );
}
