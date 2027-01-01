// 战斗之外的页面：标题、奖励、进化路线、营地、结算。
// 和战斗用同一套布局：上面是场景，下面是搭档配色的机身。数码兽也站在战斗时的位置，一样大。
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  baseId,
  cardsFor,
  evolvedForm,
  FORM_NAMES,
  movable,
  nextRoutes,
  PARTNER_IDS,
  PARTNERS,
  poolCards,
  routeForms,
  ROUTES,
  upgradable,
} from '../game/content';
import { campHeal, choices, gainOf, growth, openRoutes, restHeal, stopOf } from '../game/session';
import type { Gain, Session } from '../game/session';
import { CAMP, chapterAt, CHAPTERS } from '../game/journey';
import { BADGES } from '../game/badges';
import type { BadgeId } from '../game/badges';
import type { PartnerId, RouteId } from '../game/types';
import { BadgeIcon } from './Badges';
import { Campfire } from './Campfire';
import { Card, cardNames, CardText, Head, Wearer } from './Card';
import { Emblem } from './Emblem';
import type { EmblemName } from './Emblem';
import { Perks } from './Evolution';
import { GoalMeter, Goals } from './Goals';
import { Icon } from './icons';
import { Note } from './Note';
import { OfflineStatus, UpdateNotice } from './OfflinePanel';
import type { SaveData } from './save';
import { PickSheet } from './PickSheet';
import { Ally, backdrop } from './Scene';
import { playSound } from './sound';
import { Figure, spriteSize, useScale } from './Sprite';
import { Thing } from './Thing';
import { TopBar } from './TopBar';
import { cardsAt, chaptersOf } from './view';

type OpenSheet = (sheet: 'menu' | 'deck' | 'evolution') => void;

/** 当前搭档平时的样子；选定路线并通关后显示究极体。 */
const formOf = (s: Session, evolved = false) => evolvedForm(s.partner, s.route, evolved ? 3 : 0);

/** 上半的场景，占满机身以外的高度；屏幕太矮时按里面的数码兽撑开，整页滚动。 */
const View = ({
  stage,
  className = '',
  style,
  children,
}: {
  stage: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) => (
  <header className={`tl-view ${className}`} style={{ ...backdrop(stage), ...style }}>
    {children}
  </header>
);

/** 一站的事做完以后：只有搭档站在战斗时的位置，下一站去哪里还没定。 */
function Rest({
  session: s,
  gain = 0,
  onOpen,
  className,
  children,
}: {
  session: Session;
  /** 将要回复的生命。 */
  gain?: number;
  onOpen: OpenSheet;
  className?: string;
  /** 场景里的摆设。 */
  children?: ReactNode;
}) {
  const scale = useScale();
  const form = formOf(s);
  return (
    <View
      stage={s.index}
      className={className}
      style={{ minHeight: spriteSize(form, scale).height + 100 }}
    >
      <TopBar onOpen={onOpen} />
      {children}
      <Ally
        form={form}
        hp={s.hp}
        after={s.hp + gain}
        max={s.maxHp}
        // 还要再选路线时，那几条的进化条件一直摆着。
        goals={
          <Goals
            partner={s.partner}
            route={s.route}
            records={s.records}
            onOpen={() => onOpen('evolution')}
          />
        }
      />
    </View>
  );
}

export function TitlePage({
  save,
  onPartner,
  onStart,
  onOpen,
}: {
  save: SaveData;
  onPartner: (id: PartnerId) => void;
  onStart: () => void;
  onOpen: (sheet: 'evolution' | 'cards' | 'help' | 'settings') => void;
}) {
  return (
    <div className="tl-page">
      <View stage={0} className="is-title">
        <UpdateNotice />
        <h1 className="tl-logo" data-text="数码旅途">
          数码旅途
        </h1>
        {/* 并排站着，选中的亮着，其余在暗处；点一下换。 */}
        <div className="tl-trio" role="group" aria-label="搭档">
          {PARTNER_IDS.map((id) => (
            <button
              key={id}
              type="button"
              className={id === save.partner ? 'is-selected' : ''}
              aria-pressed={id === save.partner}
              onClick={() => onPartner(id)}
            >
              <Figure id={id} zoom={1.75} flip />
              <span className="tl-plate">
                <strong>{PARTNERS[id].name}</strong>
              </span>
            </button>
          ))}
        </div>
      </View>
      <section className="tl-body">
        <button type="button" className="tl-button is-main is-big" onClick={onStart}>
          出发
        </button>
        <div className="tl-row">
          <button type="button" className="tl-button" onClick={() => onOpen('evolution')}>
            <Icon name="spark" size={16} /> 进化
          </button>
          <button type="button" className="tl-button" onClick={() => onOpen('cards')}>
            <Icon name="book" size={16} /> 图鉴
          </button>
          <button type="button" className="tl-button" onClick={() => onOpen('help')}>
            <Icon name="help" size={16} /> 玩法
          </button>
          <button type="button" className="tl-button" onClick={() => onOpen('settings')}>
            <Icon name="gear" size={16} /> 设置
          </button>
        </div>
        <p className="tl-foot">
          {save.runs > 0 && (
            <span className="tl-wins">
              <Icon name="trophy" label="通关" />
              {save.wins}/{save.runs}
            </span>
          )}
          <OfflineStatus />
        </p>
      </section>
    </div>
  );
}

/** 打赢精英或打开宝箱：两枚徽章里拿一枚；精英之后还要抽牌。 */
export function BadgePage({
  session: s,
  onTake,
  onOpen,
}: {
  session: Session;
  onTake: (id: BadgeId) => void;
  onOpen: OpenSheet;
}) {
  const [picked, setPicked] = useState<BadgeId | null>(null);
  return (
    <div className="tl-page">
      <Rest session={s} onOpen={onOpen}>
        {stopOf(s).kind === 'chest' && <Thing id="chest" size={72} />}
      </Rest>
      <section className="tl-body">
        {picked ? <Note>{BADGES[picked].text}</Note> : <Note tone="title">选一枚徽章</Note>}
        <div className="tl-medals" role="group" aria-label="徽章">
          {s.medals.map((id) => (
            <button
              key={id}
              type="button"
              className={id === picked ? 'is-selected' : picked ? 'is-dim' : ''}
              aria-pressed={id === picked}
              onClick={() => setPicked(id)}
            >
              <BadgeIcon id={id} zoom={2} />
              <strong>{BADGES[id].name}</strong>
            </button>
          ))}
        </div>
        <footer className="tl-bottom">
          <button
            type="button"
            className="tl-button is-main"
            disabled={!picked}
            onClick={() => picked && onTake(picked)}
          >
            收下
          </button>
        </footer>
      </section>
    </div>
  );
}

/** 特殊牌会顶掉牌组里的底牌，按钮上写明是哪一张。 */
const verbOf = ({ kind, from }: Gain) =>
  kind === 'upgrade' ? '升级' : kind === 'grow' ? `换掉${cardNames([baseId(from!)])}` : '加入';

export function RewardPage({
  session: s,
  onTake,
  onOpen,
}: {
  session: Session;
  /** id 为 null 表示跳过。 */
  onTake: (id: string | null) => void;
  onOpen: OpenSheet;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const gain = picked ? gainOf(s.deck, picked) : null;
  const take = (id: string | null) => {
    setPicked(null);
    onTake(id);
  };
  return (
    <div className="tl-page">
      <Rest session={s} gain={restHeal(s)} onOpen={onOpen} />
      <section className="tl-body">
        {gain ? (
          <Note>
            <CardText id={gain.id} from={gain.kind === 'upgrade' ? gain.from : undefined} />
          </Note>
        ) : (
          <Note tone="title">
            选一张牌
            {s.total > 1 && <small>{`${s.total - s.picks + 1}/${s.total}`}</small>}
          </Note>
        )}
        <div className="tl-offers" role="group" aria-label="奖励">
          {s.offers.map((id) => {
            const got = gainOf(s.deck, id);
            const better = got.kind === 'upgrade';
            return (
              <Card
                key={id}
                id={got.id}
                from={better ? got.from : undefined}
                size="l"
                selected={id === picked}
                dim={picked !== null && id !== picked}
                tag={better ? '升级' : undefined}
                onClick={() => setPicked(id)}
              />
            );
          })}
        </div>
        <footer className="tl-bottom">
          <button type="button" className="tl-button" onClick={() => take(null)}>
            跳过
          </button>
          <button
            type="button"
            className="tl-button is-main"
            disabled={!gain}
            onClick={() => take(picked)}
          >
            {gain ? verbOf(gain) : '加入'}
          </button>
        </footer>
      </section>
    </div>
  );
}

/** 选进化路线：并排摆着，条件没做满的锁着。隐藏的那条做满了才出现，没走过之前不说是谁。 */
export function RoutePage({
  session: s,
  found,
  onChoose,
  onOpen,
}: {
  session: Session;
  /** 开放过的形态。 */
  found: string[];
  onChoose: (id: RouteId) => void;
  onOpen: OpenSheet;
}) {
  const open = openRoutes(s);
  const routes = choices(s).filter((id) => !ROUTES[id].secret || open.includes(id));
  const unknown = (id: RouteId) => !!ROUTES[id].secret && !found.includes(ROUTES[id].forms[0]);
  const nameOf = (id: RouteId) => (unknown(id) ? '？？？' : FORM_NAMES[ROUTES[id].forms[0]]);
  const [picked, setPicked] = useState<RouteId>(open[0]);
  const [look, setLook] = useState<string | null>(null);
  const route = ROUTES[picked];
  const locked = !open.includes(picked);
  const forms = routeForms(picked);
  // 之后还要再选的，只说接下来开放的牌；走到底的，把能抽到的都摆出来，核心牌排在最前。
  const cards = route.next
    ? cardsAt(s.partner, forms[0])
    : poolCards(route.abilities[0]).filter((id) => cardsFor(s.partner, picked, 3).includes(id));
  return (
    <div className="tl-page">
      <View stage={s.index + 1}>
        <TopBar onOpen={onOpen} />
        <h1 className="tl-heading">选一条进化路线</h1>
        <div className="tl-paths" role="group" aria-label="进化路线">
          {routes.map((id) => (
            <button
              key={id}
              type="button"
              className={`${id === picked ? 'is-selected' : ''}${open.includes(id) ? '' : ' is-locked'}${unknown(id) ? ' is-unknown' : ''}`}
              aria-pressed={id === picked}
              onClick={() => {
                setPicked(id);
                setLook(null);
              }}
            >
              <Figure id={ROUTES[id].forms[0]}>
                {!open.includes(id) && <Icon name="lock" size={24} label="未开放" />}
              </Figure>
              <span className="tl-plate">
                <strong>{nameOf(id)}</strong>
                {ROUTES[id].goal && !ROUTES[id].secret && (
                  <GoalMeter id={id} done={growth(s.records, id)} />
                )}
              </span>
            </button>
          ))}
        </div>
      </View>
      <section className="tl-body">
        <div className="tl-path">
          {look ? (
            <Note>
              <CardText id={look} />
            </Note>
          ) : (
            <div className="tl-route">
              <div className="tl-chain">
                {forms.map((form, i) => (
                  <span key={form.id}>
                    {i > 0 && <Icon name="next" />}
                    {!unknown(picked) && <Head id={form.id} size={32} />}
                    <span>
                      {i ? FORM_NAMES[form.id] : nameOf(picked)}
                      <small>{chaptersOf(s.partner, form)}</small>
                    </span>
                  </span>
                ))}
                {route.next && (
                  <span>
                    <Icon name="next" />
                    {nextRoutes(s.partner, picked).map((id) => (
                      <Head key={id} id={ROUTES[id].forms[0]} size={32} />
                    ))}
                  </span>
                )}
              </div>
              {locked ? (
                <p className="is-bad">
                  <Icon name="lock" /> {route.goal!.text(route.goal!.count)}才开放
                </p>
              ) : (
                <Perks route={picked} tier={forms[0].tier} brief />
              )}
            </div>
          )}
        </div>
        <div className={`tl-grid${unknown(picked) ? ' is-veiled' : ''}`}>
          {/* 特殊牌上画的是走上这条路线以后的样子。 */}
          <Wearer value={{ partner: s.partner, route: picked, found }}>
            {cards.map((id) => (
              <Card
                key={id}
                id={id}
                size="s"
                dim={locked}
                tag={
                  [...(route.core ?? []), route.swap?.to].includes(id) && !locked
                    ? '获得'
                    : undefined
                }
                selected={id === look}
                onClick={() => setLook(id === look ? null : id)}
              />
            ))}
          </Wearer>
        </div>
        <footer className="tl-bottom">
          <button
            type="button"
            className="tl-button is-main"
            disabled={locked}
            onClick={() => onChoose(picked)}
          >
            {locked ? '未开放' : `选择${nameOf(picked)}`}
          </button>
        </footer>
      </section>
    </div>
  );
}

export function CampPage({
  session: s,
  onRest,
  onTrain,
  onRemove,
  onOpen,
}: {
  session: Session;
  onRest: () => void;
  onTrain: (id: string) => void;
  onRemove: (id: string) => void;
  onOpen: OpenSheet;
}) {
  const [choice, setChoice] = useState<keyof typeof CAMP>('rest');
  const options: [id: keyof typeof CAMP, emblem: EmblemName, name: string, more?: ReactNode][] = [
    ['rest', 'tent', '休息'],
    [
      'train',
      'train',
      '特训',
      <span>
        <Icon name="star" label="升级一张牌" />
        ＋1
      </span>,
    ],
    [
      'remove',
      'cards',
      '移除',
      <span>
        <Icon name="deck" label="拿掉一张牌" />
        －1
      </span>,
    ],
  ];
  return (
    <div className="tl-page">
      <Rest session={s} gain={campHeal(s, choice)} onOpen={onOpen} className="is-night">
        <Campfire size={72} />
      </Rest>
      <section className="tl-body">
        <div className="tl-options is-three" role="group" aria-label="营地">
          {options.map(([id, emblem, name, more]) => (
            <button
              key={id}
              type="button"
              className={`tl-option${choice === id ? ' is-selected' : ''}`}
              aria-pressed={choice === id}
              onClick={() => setChoice(id)}
            >
              <Emblem name={emblem} />
              <strong>{name}</strong>
              <small>
                <span>
                  <Icon name="heart" label="生命" />＋{campHeal(s, id)}
                </span>
                {more}
              </small>
            </button>
          ))}
        </div>
        <footer className="tl-bottom">
          <button type="button" className="tl-button is-main" onClick={onRest}>
            休息
          </button>
        </footer>
      </section>
      {choice === 'train' && (
        <PickSheet
          title="升级哪一张"
          deck={s.deck.filter(upgradable)}
          upgrade
          action="升级"
          onPick={onTrain}
          onClose={() => setChoice('rest')}
        />
      )}
      {choice === 'remove' && (
        <PickSheet
          title="移除哪一张"
          deck={s.deck.filter(movable)}
          tag="移除"
          action="移除"
          onPick={onRemove}
          onClose={() => setChoice('rest')}
        />
      )}
    </div>
  );
}

export function ResultPage({
  session: s,
  onStart,
  onTitle,
}: {
  session: Session;
  onStart: () => void;
  onTitle: () => void;
}) {
  const won = s.phase === 'won';
  const form = formOf(s, won);
  useEffect(() => {
    if (won) playSound('clear');
  }, [won]);
  return (
    <div className="tl-page">
      <View stage={s.index} className={won ? 'is-won' : 'is-lost'}>
        <UpdateNotice />
        <h1 className={`tl-outcome ${won ? 'is-won' : 'is-lost'}`}>
          {won ? '通关' : `止步${CHAPTERS[chapterAt(s.index)].name}`}
        </h1>
        <div className="tl-stand">
          <Figure id={form} flip />
          <span className="tl-plate">
            <strong>{FORM_NAMES[form]}</strong>
            {s.route && <small>{ROUTES[s.route].tag}</small>}
          </span>
        </div>
      </View>
      <section className="tl-body">
        <table className="tl-records">
          <thead>
            <tr>
              <th>对手</th>
              <th>失血</th>
              <th>回合</th>
            </tr>
          </thead>
          <tbody>
            {CHAPTERS.map(({ name }, chapter) => {
              const fights = s.records.filter(({ index }) => chapterAt(index) === chapter);
              const sum = (of: (record: (typeof fights)[number]) => number) =>
                fights.reduce((total, record) => total + of(record), 0);
              return (
                fights.length > 0 && (
                  <tr key={name} className={fights.every(({ won }) => won) ? '' : 'is-lost'}>
                    <td aria-label={name}>
                      {fights
                        .flatMap(({ enemies }) => enemies)
                        .map((id, i) => (
                          <Head key={i} id={id} size={24} />
                        ))}
                    </td>
                    <td>{sum(({ hpLost }) => hpLost)}</td>
                    <td>{sum(({ rounds }) => rounds)}</td>
                  </tr>
                )
              );
            })}
          </tbody>
        </table>
        <footer className="tl-bottom">
          <button type="button" className="tl-button" onClick={onTitle}>
            回到标题
          </button>
          <button type="button" className="tl-button is-main" onClick={onStart}>
            再来一局
          </button>
        </footer>
      </section>
    </div>
  );
}
