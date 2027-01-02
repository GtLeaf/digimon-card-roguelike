// 进化图：形态按先后排开，条件写在分叉上；点一个，整页换成它。
// 一次选两条的画成一棵树；要选两次的画成一张网，几条路可以走到同一个形态。
// 没开放过的形态是影子，隐藏路线走过才画出来。
// 途中打开时，这一局还不能用的也是影子，条件做到几次亮几段，选定的路线变青，眼下能变成的那个站在黄圈里。
import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { RULES } from '../game/battle';
import {
  ABILITY_NAMES,
  cardDef,
  CARDS,
  FORM_NAMES,
  formsOf,
  PARTNER_IDS,
  PARTNERS,
  keptAt,
  passiveText,
  ROUTES,
  routesFrom,
  STAGE_NAMES,
} from '../game/content';
import { CHAPTER_LABELS, tierFrom } from '../game/journey';
import type { FormDef } from '../game/content';
import { openForms, progress, skillsOf } from '../game/session';
import type { Session } from '../game/session';
import type { Ability, Goal, PartnerId, Pool, RouteId } from '../game/types';
import { Card, Head, Wearer } from './Card';
import { Gallery } from './Gallery';
import { GOAL_ICONS, GoalBar, GoalMeter } from './Goals';
import { Icon } from './icons';
import { backdrop } from './Scene';
import { Sheet, Turner } from './Sheet';
import { crisp, Figure, spriteSize } from './Sprite';
import { cardsAt, chaptersOf } from './view';
import { AND, t } from '../lang';

/** 路线还能接着选的，画成网。 */
const branches = (partner: PartnerId) => PARTNERS[partner].routes.some((id) => ROUTES[id].next);
/** 三层形态按原画大小一共多高、最宽的一层多宽。画成树的几位取大的，换页签时大小不变。 */
const layers = PARTNER_IDS.filter((partner) => !branches(partner)).map((partner) =>
  [1, 2, 3].map((tier) =>
    formsOf(partner)
      .filter((form) => form.tier === tier)
      .map(({ id }) => spriteSize(id, 1)),
  ),
);
const TALL = Math.max(
  ...layers.map((rows) =>
    rows.reduce((sum, row) => sum + Math.max(...row.map(({ height }) => height)), 0),
  ),
);
const WIDE = Math.max(
  ...layers.flat().map((row) => row.reduce((sum, { width }) => sum + width, 0)),
);
/** 名字、条件和连线至少要占的高度。 */
const AIR = 210;

/** 一回合进化要花的羁绊，和战斗里的羁绊槽是同一个样子。 */
const Cost = ({ count = RULES.evolveCost }: { count?: number }) => (
  <span className="tl-bond" role="img" aria-label={t(`花 ${count} 格羁绊`, `Costs ${count} Bond`)}>
    {Array.from({ length: count }, (_, i) => (
      <i key={i} className="is-full" />
    ))}
  </span>
);

export function Evolution({
  partner: first,
  session,
  seen,
  found,
  onClose,
}: {
  /** 先翻到哪位搭档。 */
  partner: PartnerId;
  session: Session | null;
  seen: string[];
  /** 开放过的形态。 */
  found: string[];
  onClose: () => void;
}) {
  const [partner, setPartner] = useState(first);
  /** 点开的形态。 */
  const [look, setLook] = useState<string | null>(null);
  /** 从形态页点过去看的牌。 */
  const [card, setCard] = useState<string | null>(null);
  const tree = useRef<HTMLDivElement>(null);
  /** 图能用的大小，不含四周的空。 */
  const [box, setBox] = useState({ width: 332, height: 520 });
  const scale = Math.max(1, crisp(Math.min(box.width / WIDE, (box.height - AIR) / TALL)));
  useLayoutEffect(() => {
    const area = tree.current!;
    const fit = () => {
      // 全面屏底下那一条不能用。
      const { paddingLeft, paddingBottom } = getComputedStyle(area);
      setBox({
        width: area.clientWidth - 2 * parseFloat(paddingLeft),
        height: area.clientHeight - parseFloat(paddingBottom),
      });
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(area);
    return () => watch.disconnect();
  }, []);

  // 隐藏路线没走过就当没有，连影子也不画。
  const forms = formsOf(partner).filter(
    ({ id, route }) => !(route && ROUTES[route].secret) || found.includes(id),
  );
  const web = branches(partner);
  // 不在途中，或者翻到另一位搭档时，亮着的是以前开放过的。
  const run = session?.partner === partner ? session : null;
  const { open, now } = run ? openForms(run) : { open: [forms[0].id, ...found], now: null };
  /** 从没走到过的不说是谁，只留条件当目标。 */
  const known = (id: string) => open.includes(id) || found.includes(id);
  const nameOf = (id: string) => (known(id) ? FORM_NAMES[id] : t('？？？', '???'));
  /** 走过的变青；已经走不到的暗下去。 */
  const taken = (route: RouteId | null) =>
    !run?.route || !route
      ? ''
      : run.path.includes(route)
        ? ' is-taken'
        : routesFrom(ROUTES[run.route].next ?? []).includes(route)
          ? ''
          : ' is-passed';

  const node = ({ id, route }: FormDef, size = scale) => (
    <button
      type="button"
      className={`tl-node${open.includes(id) ? '' : ' is-shadow'}${taken(route)}${id === now ? ' is-now' : ''}`}
      aria-label={`${nameOf(id)}${open.includes(id) ? '' : t('，还没开放', ', not open yet')}`}
      onClick={() => setLook(id)}
    >
      <Figure id={id} scale={size} flip />
      <strong>{nameOf(id)}</strong>
    </button>
  );
  const stage = (tier: number) => (
    <h3>
      {STAGE_NAMES[tier]}
      <small>
        {chaptersOf(
          partner,
          forms.find((form) => form.tier === tier)!,
        )}
      </small>
    </h3>
  );
  const at = forms.findIndex((form) => form.id === look);
  return (
    // 点开哪个形态，它的特殊牌上画的就是哪条路线的数码兽。
    <Wearer value={{ partner, route: forms[at]?.route ?? null, found }}>
      <Sheet
        title={t('进化', 'Evolve')}
        page
        partner={partner}
        covered={card !== null}
        onClose={look ? () => setLook(null) : onClose}
        head={
          <nav className="tl-tabs" aria-label={t('搭档', 'Partner')}>
            {PARTNER_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className={id === partner ? 'is-selected' : ''}
                aria-pressed={id === partner}
                onClick={() => {
                  setPartner(id);
                  setLook(null);
                }}
              >
                <Head id={id} />
                {PARTNERS[id].name}
              </button>
            ))}
          </nav>
        }
      >
        <div className={`tl-tree${web ? ' is-web' : ''}`} ref={tree} inert={look !== null}>
          {web ? (
            <Web partner={partner} forms={forms} box={box} run={run} taken={taken} node={node} />
          ) : (
            <>
              <div className="tl-root">
                <div>
                  {node(forms[0])}
                  <span>
                    <Cost />
                    <Icon name="next" size={16} />
                  </span>
                </div>
                {node(forms[1])}
                {stage(1)}
              </div>
              <div className="tl-fork">
                {PARTNERS[partner].routes.map((id) => (
                  <span key={id} className={taken(id)}>
                    <GoalBar id={id} done={run ? progress(run, id) : undefined} />
                  </span>
                ))}
              </div>
              {[2, 3].map((tier) => (
                <section key={tier} className="tl-tier">
                  {stage(tier)}
                  {forms
                    .filter((form) => form.tier === tier)
                    .map((form) => (
                      <div key={form.id} className={taken(form.route)}>
                        {node(form)}
                      </div>
                    ))}
                </section>
              ))}
            </>
          )}
        </div>
        {look && (
          <Form
            form={forms[at]}
            partner={partner}
            run={run}
            ready={open.includes(look)}
            known={known(look)}
            seen={seen}
            onCard={setCard}
            onTurn={(by) => setLook(forms[(at + by + forms.length) % forms.length].id)}
          />
        )}
      </Sheet>
      {card && <Gallery seen={seen} card={card} onClose={() => setCard(null)} />}
    </Wearer>
  );
}

/** 点开的一个形态：怎么变成它、有什么本事、开放哪些牌；没走到过的只写怎么变成它。大小和战斗里一样。 */
function Form({
  form,
  partner,
  run,
  ready,
  known,
  seen,
  onCard,
  onTurn,
}: {
  form: FormDef;
  partner: PartnerId;
  run: Session | null;
  /** 已经开放；没开放的是影子。 */
  ready: boolean;
  /** 这一局或以前走到过。 */
  known: boolean;
  seen: string[];
  onCard: (id: string) => void;
  onTurn: (by: number) => void;
}) {
  const { id, tier, until, route } = form;
  const cards = known ? cardsAt(partner, form) : [];
  const pools = [...new Set(cards.map((card) => CARDS[card].pool))];
  return (
    <section className="tl-form">
      <div className="tl-view" style={backdrop(tierFrom(tier))}>
        <span key={id} className={ready ? '' : 'is-shadow'}>
          <Figure id={id} flip />
        </span>
      </div>
      <h2>
        {known ? FORM_NAMES[id] : t('？？？', '???')}
        <small>
          {STAGE_NAMES[route && ROUTES[route].secret ? until : tier]}{' '}
          {tier > 0 && chaptersOf(partner, form)}
        </small>
      </h2>
      <How form={form} run={run} />
      {known && route && (
        <Perks
          route={route}
          tier={tier}
          skills={run?.path.includes(route) ? skillsOf({ ...run, route }, tier) : undefined}
        />
      )}
      {cards.length > 0 && (
        <h3>
          {tier
            ? t(
                `新开放的${pools.map(poolName).join(AND)}牌`,
                `New ${pools.map(poolName).join(AND)} cards`,
              )
            : t('开局的牌', 'Starting cards')}
        </h3>
      )}
      <div
        className="tl-opens"
        style={
          { '--n': cards.length > 9 ? 5 : cards.length > 5 ? 3 : cards.length } as CSSProperties
        }
      >
        {cards.map((card) => (
          <Card
            key={card}
            id={card}
            size="tile"
            unmet={!seen.includes(card)}
            aria-label={
              seen.includes(card) ? undefined : t('还没见过的牌', "A card you haven't seen")
            }
            onClick={() => onCard(card)}
          />
        ))}
      </div>
      <Turner onTurn={onTurn} />
    </section>
  );
}

const abilityNames = (ids: Ability[]) => ids.map((id) => ABILITY_NAMES[id]).join(AND);
const poolName = (pool: Pool) => ABILITY_NAMES[pool as keyof typeof ABILITY_NAMES];

/** 怎样才算做到一次。 */
const HINTS: Partial<Record<Goal['stat'], string>> = {
  precise: t('护盾和攻击落在同一格', "your Shield lands on the attack's step"),
  bloodCards: t('要付生命，或咬中能回复的牌都算', 'cards that cost HP or heal when they hit'),
  cancelled: t('打出破绽，或推出时间轴', 'cause a Break or push moves off the timeline'),
  spent: t('带「－」的噬能牌会用掉', 'Charge cards marked "－" use it up'),
  rushBond: t('精准和破绽都能多攒', 'Perfect guards and Breaks give extra'),
};
/** 怎么变成它。 */
function How({ form: { id, tier, route }, run }: { form: FormDef; run: Session | null }) {
  if (!route)
    return (
      <p>
        {tier ? (
          <>
            <Cost />{' '}
            {t(
              `花 ${RULES.evolveCost} 格羁绊，进化一回合`,
              `Spend ${RULES.evolveCost} Bond to evolve for a turn`,
            )}
          </>
        ) : (
          t('平时的样子', 'Its everyday form')
        )}
      </p>
    );
  const { goal, after, forms } = ROUTES[route];
  if (id !== forms[0])
    return (
      <p>{t(`到了${CHAPTER_LABELS[tier - 1]}就开放`, `Opens in ${CHAPTER_LABELS[tier - 1]}`)}</p>
    );
  if (!goal)
    return (
      <p>
        {after === 'fight'
          ? t('打完第一场就能选', 'Opens after the first fight')
          : t('打败第一章的首领就能选', 'Opens after the Chapter 1 boss')}
      </p>
    );
  return (
    <>
      <GoalBar id={route} done={run ? progress(run, route) : undefined} />
      <p className="is-hint">
        {after === 'fight' ? t('第一场里，', 'In fight 1: ') : t('第一章里，', 'In Chapter 1: ')}
        {HINTS[goal.stat] ?? (
          <>
            {t('带 ', 'any card with ')}
            <Icon name={GOAL_ICONS[goal.stat]} />
            {t(' 的牌都算', ' counts')}
          </>
        )}
      </p>
    </>
  );
}

/** 走这条路线有什么本事：进化时的被动、不进化也有的一项，和另外抽得到的牌。 */
export function Perks({
  route,
  tier,
  skills,
  brief = false,
}: {
  route: RouteId;
  tier: number;
  /** 真的走到这里时会的能力；不给就把带得过来的也写上。 */
  skills?: Ability[];
  /** 只写本事，不写抽得到哪些牌。 */
  brief?: boolean;
}) {
  const { early, abilities, cost, swap } = ROUTES[route];
  const text = passiveText(route, tier);
  // 主要能力的牌就摆在下面，有被动的只写另外的几种。
  const more = brief ? [] : (skills ?? abilities).slice(text ? 1 : 0);
  const kept = brief || skills ? [] : keptAt(route, tier);
  if (!text && !cost && !early && !swap && !more.length && !kept.length) return null;
  return (
    <p className="tl-perks">
      {text && (
        <>
          <Icon name="spark" label={t('进化时', 'When evolved')} />
          {text}
        </>
      )}
      {cost && (
        <span>
          <Icon name="spark" />
          {t(`只花 ${cost} 格羁绊`, `Only ${cost} Bond`)}
        </span>
      )}
      {early && (
        <span>
          <Icon name="shield" />
          {t('早 1 格也算精准', '1 step early counts')}
        </span>
      )}
      {swap && (
        <span>
          <Icon name="deck" />
          {t(
            `${cardDef(swap.from).name}换成${cardDef(swap.to).name}`,
            `${cardDef(swap.from).name} becomes ${cardDef(swap.to).name}`,
          )}
        </span>
      )}
      {more.length > 0 && (
        <span>
          <Icon name="deck" />
          {t(
            `${text && '也'}抽${abilityNames(more)}牌`,
            `${text ? 'Also finds' : 'Finds'} ${abilityNames(more)} cards`,
          )}
        </span>
      )}
      {kept.length > 0 && (
        <span>
          <Icon name="deck" />
          {t(`会${abilityNames(kept)}的，照旧能抽`, `Keeps ${abilityNames(kept)} if you have it`)}
        </span>
      )}
    </p>
  );
}

/** 一格宽算两份，三列就是六份，正中在 1、3、5。 */
const COLUMNS = 6;
/**
 * 要选两次的搭档：每个形态占一格，几条路可以汇到同一格。
 * 一层里从左到右按路线的先后排，下一层尽量站在上一层的正下方；x 是正中在第几份。
 * 隐藏路线画出来时单独站在右上角，上面几层靠左给它让出一格；没画时居中。
 */
function placesOf(partner: PartnerId, shift: number) {
  const routes = routesFrom(PARTNERS[partner].routes).filter((id) => !ROUTES[id].secret);
  const places = new Map<string, { row: number; x: number }>();
  for (const tier of [1, 2])
    routes
      .filter((id) => ROUTES[id].tier === tier)
      .forEach((id, column) =>
        ROUTES[id].forms.forEach((form, i) =>
          places.set(form, { row: tier + i, x: column * 2 + 1 + (tier === 1 ? shift : 0) }),
        ),
      );
  return places;
}
/** 连线这一层的高度。 */
const WIRE = 30;
function Web({
  partner,
  forms,
  box,
  run,
  taken,
  node,
}: {
  partner: PartnerId;
  /** 画出来的形态。 */
  forms: FormDef[];
  box: { width: number; height: number };
  run: Session | null;
  taken: (route: RouteId | null) => string;
  node: (form: FormDef, scale: number) => ReactNode;
}) {
  const secret = forms.find(({ route }) => route && ROUTES[route].secret);
  const root = secret ? 2 : 3;
  const places = placesOf(partner, root - 2);
  const rows = [1, 2, 3].map((row) => forms.filter(({ id }) => places.get(id)?.row === row));
  const tall = [[forms[0]], ...rows].reduce(
    (sum, row) => sum + Math.max(...row.map(({ id }) => spriteSize(id, 1).height)),
    0,
  );
  // 名字、连线和条件之外，剩下的高度都给立绘；放不下时缩到比一格还小一档。
  const scale = Math.max(
    0.5,
    crisp(Math.min(box.width / 340, (box.height - 4 * 26 - 2 * WIRE - 60) / tall)),
  );
  const x = (id: string) => (id === forms[0].id ? root : places.get(id)!.x);
  /** 上一层到这一层的连线：谁连到谁。走过的画在最上面。 */
  const wires = (row: FormDef[]) =>
    row
      .flatMap((form) => {
        const route = form.route!;
        const step = ROUTES[route].forms.indexOf(form.id);
        if (step)
          return [{ from: ROUTES[route].forms[step - 1], to: form.id, state: taken(route) }];
        const parents = forms.filter(({ route: up }) =>
          up ? ROUTES[up].next?.includes(route) : ROUTES[route].tier === 1,
        );
        return parents.map(({ id, route: up }) => ({
          from: id,
          to: form.id,
          state:
            run?.path.includes(route) && up && !run.path.includes(up) ? ' is-passed' : taken(route),
        }));
      })
      .sort((a, b) => +a.state.includes('taken') - +b.state.includes('taken'));
  return (
    <div className="tl-web">
      <div className="tl-web-root" style={{ width: `${(root / COLUMNS) * 200}%` }}>
        {node(forms[0], scale)}
      </div>
      {secret && <div className={`tl-web-secret${taken(secret.route)}`}>{node(secret, scale)}</div>}
      {rows.map((row, i) => (
        <section key={i}>
          <svg viewBox={`0 0 ${COLUMNS} 10`} preserveAspectRatio="none" aria-hidden="true">
            {wires(row).map(({ from, to, state }) => (
              <path key={from + to} className={state} d={`M${x(from)} 0V5H${x(to)}V10`} />
            ))}
          </svg>
          {row.map((form) => (
            <div
              key={form.id}
              className={taken(form.route)}
              style={{ gridColumn: `${x(form.id)} / span 2` }}
            >
              {ROUTES[form.route!].goal && ROUTES[form.route!].forms[0] === form.id && (
                <span
                  className={`tl-goal${run && progress(run, form.route!) >= ROUTES[form.route!].goal!.count ? ' is-full' : ''}`}
                >
                  <GoalMeter id={form.route!} done={run ? progress(run, form.route!) : 0} />
                </span>
              )}
              {node(form, scale)}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
