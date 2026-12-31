// 战斗之外的页面：标题、敌人牌、奖励、进化路线、营地、结算。
// 和战斗用同一套布局：上面是场景，下面是搭档配色的机身。数码兽也站在战斗时的位置，一样大。
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  baseId,
  cardDef,
  cardsFor,
  ENEMIES,
  evolvedForm,
  FORM_NAMES,
  GAUNTLET,
  nextRoutes,
  PARTNER_IDS,
  PARTNERS,
  poolCards,
  routeForms,
  ROUTES,
  upgradable,
} from '../game/content';
import { campHeal, choices, gainOf, growth, openRoutes } from '../game/session';
import type { Gain, Session } from '../game/session';
import type { PartnerId, RouteId } from '../game/types';
import { Campfire } from './Campfire';
import { Card, cardNames, CardText, DeckGrid, Head, Wearer } from './Card';
import { Perks } from './Evolution';
import { GoalMeter, Goals } from './Goals';
import { Icon } from './icons';
import { Note } from './Note';
import { OfflineStatus, UpdateNotice } from './OfflinePanel';
import type { SaveData } from './save';
import { Ally, backdrop, Foes } from './Scene';
import { Sheet } from './Sheet';
import { playSound } from './sound';
import { Figure, spriteSize, useScale } from './Sprite';
import { TopBar } from './TopBar';
import { cardsAt, fightsOf } from './view';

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

/** 两场战斗之间：搭档和下一场的敌人都站在战斗时的位置。 */
function Ahead({
  session: s,
  index,
  gain = 0,
  onOpen,
  className,
  children,
}: {
  session: Session;
  index: number;
  /** 将要回复的生命。 */
  gain?: number;
  onOpen: OpenSheet;
  className?: string;
  /** 场景里的摆设。 */
  children?: ReactNode;
}) {
  const scale = useScale();
  const form = formOf(s);
  const foes = s.plan[index];
  const names = foes.map((id) => ENEMIES[id].name).join('、');
  const tall = Math.max(...[form, ...foes].map((id) => spriteSize(id, scale).height));
  return (
    <View stage={index} className={className} style={{ minHeight: tall + 100 }}>
      <TopBar index={index} onOpen={onOpen}>
        <span className="tl-round" aria-label={`下一场：${names}`}>
          下一场
        </span>
      </TopBar>
      {children}
      <Foes ids={foes}>
        {foes.map((id, i) => (
          <span key={i} className="tl-foe">
            <Figure id={id} />
          </span>
        ))}
      </Foes>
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

/** 从牌组里挑一张：要换牌或升级时才升起来，平时不占地方。 */
function PickSheet({
  title,
  deck,
  tag,
  action,
  show,
  onPick,
  onClose,
}: {
  title: string;
  /** 能挑的牌。 */
  deck: string[];
  tag?: string;
  /** 按钮上的字。 */
  action: string;
  /** 每张换成另一张来显示，例如升级后的样子。 */
  show?: (id: string) => string;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <Sheet title={title} onClose={onClose}>
      <Note>{picked && <CardText id={show ? show(picked) : picked} />}</Note>
      <DeckGrid deck={deck} selected={picked} tag={tag} show={show} onPick={setPicked} />
      <button
        type="button"
        className="tl-button is-main"
        disabled={!picked}
        onClick={() => picked && onPick(picked)}
      >
        {action}
      </button>
    </Sheet>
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
              <Figure id={id} zoom={1.4} flip />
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

/** 敌人牌：只能带一张，现在带着的摆在旁边好比较。 */
export function LootPage({
  session: s,
  onTake,
  onOpen,
}: {
  session: Session;
  /** null 表示都不要。 */
  onTake: (id: string | null) => void;
  onOpen: OpenSheet;
}) {
  const [picked, setPicked] = useState<string | null>(s.drops.length > 1 ? null : s.drops[0]);
  const [look, setLook] = useState<string | null>(picked);
  const upgrade = (id: string) => !!s.loot && baseId(id) === s.loot;
  return (
    <div className="tl-page">
      <Ahead session={s} index={s.index + 1} onOpen={onOpen} />
      <section className="tl-body">
        {look ? (
          <Note>
            <CardText id={look} />
          </Note>
        ) : (
          <Note tone="title">
            带走一张敌人牌 <small>每场用一次</small>
          </Note>
        )}
        <div className="tl-offers" role="group" aria-label="敌人牌">
          {s.loot && <Card id={s.loot} size="l" dim tag="现有" onClick={() => setLook(s.loot)} />}
          {s.drops.map((id) => (
            <Card
              key={id}
              id={id}
              size="l"
              selected={id === picked}
              dim={picked !== null && id !== picked}
              tag={upgrade(id) ? '升级' : '掉落'}
              onClick={() => {
                setPicked(id);
                setLook(id);
              }}
            />
          ))}
        </div>
        <footer className="tl-bottom">
          <button type="button" className="tl-button" onClick={() => onTake(null)}>
            不要
          </button>
          <button
            type="button"
            className="tl-button is-main"
            disabled={!picked}
            onClick={() => onTake(picked)}
          >
            {picked && upgrade(picked) ? '升级' : s.loot ? '换上' : '带上'}
          </button>
        </footer>
      </section>
    </div>
  );
}

/** 特殊牌会顶掉牌组里的底牌，按钮上写明是哪一张。 */
const verbOf = ({ kind, from }: Gain) =>
  kind === 'upgrade' ? '升级' : kind === 'grow' ? `换掉${cardNames([baseId(from!)])}` : '换入';

export function RewardPage({
  session: s,
  onTake,
  onOpen,
}: {
  session: Session;
  /** id 为 null 表示跳过；新牌要用 replace 指定换掉哪一张。 */
  onTake: (id: string | null, replace?: string) => void;
  onOpen: OpenSheet;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  /** 正在挑换掉哪一张。 */
  const [swapping, setSwapping] = useState(false);
  const total = GAUNTLET[s.index].picks;
  const gain = picked ? gainOf(s.deck, picked) : null;
  const take = (id: string | null, old?: string) => {
    setPicked(null);
    setSwapping(false);
    onTake(id, old);
  };
  return (
    <div className="tl-page">
      <Ahead session={s} index={s.index + 1} onOpen={onOpen} />
      <section className="tl-body">
        {gain ? (
          <Note>
            <CardText id={gain.id} />
          </Note>
        ) : (
          <Note tone="title">
            选一张牌
            {total > 1 && <small>{`${total - s.picks + 1}/${total}`}</small>}
          </Note>
        )}
        <div className="tl-offers" role="group" aria-label="奖励">
          {s.offers.map((id) => (
            <Card
              key={id}
              id={gainOf(s.deck, id).id}
              size="l"
              selected={id === picked}
              dim={picked !== null && id !== picked}
              tag={gainOf(s.deck, id).kind === 'upgrade' ? '升级' : undefined}
              onClick={() => setPicked(id)}
            />
          ))}
        </div>
        <footer className="tl-bottom">
          <button type="button" className="tl-button" onClick={() => take(null)}>
            跳过
          </button>
          <button
            type="button"
            className="tl-button is-main"
            disabled={!gain}
            onClick={() => (gain!.from ? take(picked) : setSwapping(true))}
          >
            {gain ? verbOf(gain) : '换入'}
          </button>
        </footer>
      </section>
      {swapping && picked && (
        <PickSheet
          title={`「${cardDef(picked).name}」换掉哪一张`}
          deck={s.deck}
          tag="换掉"
          action="换掉"
          onPick={(old) => take(picked, old)}
          onClose={() => setSwapping(false)}
        />
      )}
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
        <TopBar index={s.index + 1} onOpen={onOpen} />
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
                      <small>{fightsOf(s.partner, form)}</small>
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
                tag={route.core?.includes(id) && !locked ? '获得' : undefined}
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
  onOpen,
}: {
  session: Session;
  onRest: () => void;
  onTrain: (id: string) => void;
  onOpen: OpenSheet;
}) {
  const [training, setTraining] = useState(false);
  return (
    <div className="tl-page">
      <Ahead
        session={s}
        index={s.index}
        gain={campHeal(s, training ? 'train' : 'rest')}
        onOpen={onOpen}
        className="is-night"
      >
        <Campfire size={72} />
      </Ahead>
      <section className="tl-body">
        <div className="tl-options" role="group" aria-label="营地">
          <button
            type="button"
            className={`tl-option${training ? '' : ' is-selected'}`}
            aria-pressed={!training}
            onClick={() => setTraining(false)}
          >
            <Icon name="tent" size={24} />
            <strong>休息</strong>
            <small>
              <Icon name="heart" label="生命" />＋{campHeal(s, 'rest')}
            </small>
          </button>
          <button
            type="button"
            className={`tl-option${training ? ' is-selected' : ''}`}
            aria-pressed={training}
            onClick={() => setTraining(true)}
          >
            <Icon name="train" size={24} />
            <strong>特训</strong>
            <small>
              <Icon name="heart" label="生命" />＋{campHeal(s, 'train')}
              <Icon name="star" label="升级一张牌" />
              ＋1
            </small>
          </button>
        </div>
        <footer className="tl-bottom">
          <button type="button" className="tl-button is-main" onClick={onRest}>
            休息
          </button>
        </footer>
      </section>
      {training && (
        <PickSheet
          title="升级哪一张"
          deck={s.deck.filter(upgradable)}
          show={(id) => `${id}+`}
          action="升级"
          onPick={onTrain}
          onClose={() => setTraining(false)}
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
          {won ? '通关' : `止步${s.records.at(-1)?.label ?? '途中'}`}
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
              <th>精准</th>
              <th>破绽</th>
            </tr>
          </thead>
          <tbody>
            {s.records.map((record, index) => (
              <tr key={index} className={record.won ? '' : 'is-lost'}>
                <td aria-label={record.label}>
                  {record.enemies.map((id, i) => (
                    <Head key={i} id={id} size={24} />
                  ))}
                </td>
                <td>{record.hpLost}</td>
                <td>{record.rounds}</td>
                <td>{record.precise}</td>
                <td>{record.breaks}</td>
              </tr>
            ))}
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
