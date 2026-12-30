// 进化图：一位搭档的六个形态排成一棵树，条件写在分叉上；点一个，整页换成它。
// 途中打开时，还不能用的形态是影子，条件做到几次亮几段，选定的路线变青，眼下能变成的那个站在黄圈里。
import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { RULES } from '../game/battle';
import {
  ABILITY_NAMES,
  CARDS,
  FORM_NAMES,
  formsOf,
  GAUNTLET,
  PARTNER_IDS,
  PARTNERS,
  passiveValue,
  ROUTE_AFTER,
  ROUTES,
  STAGE_NAMES,
} from '../game/content';
import type { FormDef } from '../game/content';
import { openForms, progress } from '../game/session';
import type { Session } from '../game/session';
import type { PartnerId, Pool, RouteId } from '../game/types';
import { Card, Head } from './Card';
import { Gallery } from './Gallery';
import { GOAL_ICONS, GoalBar } from './Goals';
import { Icon } from './icons';
import { backdrop } from './Scene';
import { Sheet, Turner } from './Sheet';
import { crisp, Figure, spriteSize } from './Sprite';
import { cardsAt, fightsOf } from './view';

/** 三层形态按原画大小一共多高、最宽的一层多宽。两位搭档取大的，换页签时大小不变。 */
const layers = PARTNER_IDS.map((partner) =>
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
const Cost = () => (
  <span className="tl-bond" role="img" aria-label={`花 ${RULES.evolveCost} 格羁绊`}>
    {Array.from({ length: RULES.evolveCost }, (_, i) => (
      <i key={i} className="is-full" />
    ))}
  </span>
);

export function Evolution({
  partner: first,
  session,
  seen,
  onClose,
}: {
  /** 先翻到哪位搭档。 */
  partner: PartnerId;
  session: Session | null;
  seen: string[];
  onClose: () => void;
}) {
  const [partner, setPartner] = useState(first);
  /** 点开的形态。 */
  const [look, setLook] = useState<string | null>(null);
  /** 从形态页点过去看的牌。 */
  const [card, setCard] = useState<string | null>(null);
  const tree = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const box = tree.current!;
    const fit = () => {
      // 全面屏底下那一条不能用。
      const { paddingLeft, paddingBottom } = getComputedStyle(box);
      const width = box.clientWidth - 2 * parseFloat(paddingLeft);
      const height = box.clientHeight - parseFloat(paddingBottom);
      setScale(Math.max(1, crisp(Math.min(width / WIDE, (height - AIR) / TALL))));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  const forms = formsOf(partner);
  // 另一位搭档没在途中，看的是全貌，都亮着。
  const run = session?.partner === partner ? session : null;
  const { open, now } = run ? openForms(run) : { open: forms.map((form) => form.id), now: null };
  const taken = (route: RouteId | null) =>
    !run?.route || !route ? '' : route === run.route ? ' is-taken' : ' is-passed';

  const node = ({ id, route }: FormDef) => (
    <button
      type="button"
      className={`tl-node${open.includes(id) ? '' : ' is-shadow'}${taken(route)}${id === now ? ' is-now' : ''}`}
      aria-label={`${FORM_NAMES[id]}${open.includes(id) ? '' : '，还没开放'}`}
      onClick={() => setLook(id)}
    >
      <Figure id={id} scale={scale} flip />
      <strong>{FORM_NAMES[id]}</strong>
    </button>
  );
  const stage = (tier: number) => (
    <h3>
      {STAGE_NAMES[tier]}
      <small>{fightsOf(tier)}</small>
    </h3>
  );
  const at = forms.findIndex((form) => form.id === look);
  return (
    <>
      <Sheet
        title="进化"
        page
        partner={partner}
        covered={card !== null}
        onClose={look ? () => setLook(null) : onClose}
        head={
          <nav className="tl-tabs" aria-label="搭档">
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
        <div className="tl-tree" ref={tree} inert={look !== null}>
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
        </div>
        {look && (
          <Form
            form={forms[at]}
            partner={partner}
            run={run}
            ready={open.includes(look)}
            seen={seen}
            onCard={setCard}
            onTurn={(by) => setLook(forms[(at + by + forms.length) % forms.length].id)}
          />
        )}
      </Sheet>
      {card && <Gallery seen={seen} card={card} onClose={() => setCard(null)} />}
    </>
  );
}

/** 点开的一个形态：怎么变成它、有什么本事、开放哪些牌。大小和战斗里一样。 */
function Form({
  form,
  partner,
  run,
  ready,
  seen,
  onCard,
  onTurn,
}: {
  form: FormDef;
  partner: PartnerId;
  run: Session | null;
  /** 现在能用；还不能用的是影子。 */
  ready: boolean;
  seen: string[];
  onCard: (id: string) => void;
  onTurn: (by: number) => void;
}) {
  const { id, tier, route } = form;
  const cards = cardsAt(partner, form);
  const pools = [...new Set(cards.map((card) => CARDS[card].pool))];
  const first = GAUNTLET.findIndex((stage) => stage.tier === tier);
  return (
    <section className="tl-form">
      <div className="tl-view" style={backdrop(Math.max(0, first))}>
        <span key={id} className={ready ? '' : 'is-shadow'}>
          <Figure id={id} flip />
        </span>
      </div>
      <h2>
        {FORM_NAMES[id]}
        <small>
          {STAGE_NAMES[tier]} {tier > 0 && fightsOf(tier)}
        </small>
      </h2>
      <How tier={tier} route={route} run={run} />
      {route && <Perks route={route} tier={tier} />}
      <h3>{tier ? `新开放的${pools.map(poolName).join('、')}牌` : '开局的牌'}</h3>
      <div
        className="tl-opens"
        style={{ '--n': cards.length > 5 ? 3 : cards.length } as CSSProperties}
      >
        {cards.map((card) => (
          <Card
            key={card}
            id={card}
            size="tile"
            unmet={!seen.includes(card)}
            aria-label={seen.includes(card) ? undefined : `${CARDS[card].name}，还没见过`}
            onClick={() => onCard(card)}
          />
        ))}
      </div>
      <Turner onTurn={onTurn} />
    </section>
  );
}

const poolName = (pool: Pool) => ABILITY_NAMES[pool as keyof typeof ABILITY_NAMES];

/** 怎么变成它。 */
function How({ tier, route, run }: { tier: number; route: RouteId | null; run: Session | null }) {
  let text: ReactNode = '平时的样子';
  if (tier === 1)
    text = (
      <>
        <Cost /> 花 {RULES.evolveCost} 格羁绊，进化一回合
      </>
    );
  if (tier === 3) text = `打到第 ${GAUNTLET.findIndex((stage) => stage.tier === 3) + 1} 场就开放`;
  if (tier !== 2 || !route) return <p>{text}</p>;
  const { stat } = ROUTES[route].goal;
  return (
    <>
      <GoalBar id={route} done={run ? progress(run, route) : undefined} />
      <p className="is-hint">
        前 {ROUTE_AFTER + 1} 场里，
        {stat === 'precise' ? (
          '护盾和攻击落在同一格'
        ) : (
          <>
            带 <Icon name={GOAL_ICONS[stat]} /> 的牌都算
          </>
        )}
      </p>
    </>
  );
}

/** 走这条路线有什么本事：进化时的被动、不进化也有的一项，和另外抽得到的牌。 */
export function Perks({ route, tier }: { route: RouteId; tier: number }) {
  const { passive, early, abilities } = ROUTES[route];
  return (
    <p className="tl-perks">
      <Icon name="spark" label="进化时" />
      {passive(passiveValue(route, tier))}
      {early && (
        <span>
          <Icon name="shield" />早 1 格也算精准
        </span>
      )}
      {abilities.slice(1).map((ability) => (
        <span key={ability}>
          <Icon name="deck" />
          也抽{ABILITY_NAMES[ability]}牌
        </span>
      ))}
    </p>
  );
}
