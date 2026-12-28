// 战斗之外的页面：标题、敌人牌、奖励、进化路线、营地、结算。
// 和战斗用同一套布局：上面是场景，下面是搭档配色的机身，点过的牌在说明屏上看效果。
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  baseId,
  cardDef,
  ENEMIES,
  evolvedForm,
  FORM_NAMES,
  GAUNTLET,
  PARTNER_IDS,
  PARTNERS,
  passiveValue,
  poolCards,
  ROUTES,
  upgradable,
} from '../game/content';
import { campHeal, growth, openRoutes } from '../game/session';
import type { Session } from '../game/session';
import type { PartnerId, RouteId } from '../game/types';
import { Campfire } from './Campfire';
import { Card, CardText, DeckGrid, Forms, Head } from './Card';
import { GoalMeter, Goals, GoalText } from './Goals';
import { Icon } from './icons';
import { OfflineStatus, UpdateNotice } from './OfflinePanel';
import type { SaveData } from './save';
import { allyRoom, backdrop, Bar } from './Scene';
import { playSound } from './sound';
import { Sprite } from './Sprite';
import { TopBar } from './TopBar';
import { useSize } from './useSize';
import type { Size } from './useSize';

type OpenSheet = (sheet: 'menu' | 'deck') => void;

/** 当前搭档平时的样子；选定路线并通关后显示究极体。 */
const formOf = (s: Session, evolved = false) => evolvedForm(s.partner, s.route, evolved ? 3 : 0);

/** 上半的场景，占满机身以外的高度。 */
function View({
  stage,
  className = '',
  children,
}: {
  stage: number;
  className?: string;
  children: (size: Size) => ReactNode;
}) {
  const [ref, size] = useSize<HTMLElement>({ width: 390, height: 260 });
  return (
    <header ref={ref} className={`tl-view ${className}`} style={backdrop(stage)}>
      {children(size)}
    </header>
  );
}

/** 两只数码兽并排，选中的站在前面，另一只在暗处；点一下换。 */
function Duo<T extends string>({
  label,
  options,
  picked,
  size,
  flip = false,
  onPick,
}: {
  label: string;
  options: { id: T; form: string; name: string; tag: string }[];
  picked: T;
  size: number;
  flip?: boolean;
  onPick: (id: T) => void;
}) {
  return (
    <div className="tl-duo" role="group" aria-label={label}>
      {options.map(({ id, form, name, tag }) => {
        const room = id === picked ? size : Math.round(size * 0.68);
        return (
          <button
            key={id}
            type="button"
            className={id === picked ? 'is-selected' : ''}
            aria-pressed={id === picked}
            onClick={() => onPick(id)}
          >
            <span className="tl-figure" style={{ width: room, height: room }}>
              <span>
                <Sprite id={form} size={room} zoom={3} flip={flip} />
              </span>
            </span>
            <span className="tl-plate">
              <strong>{name}</strong>
              <small>{tag}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** 两场战斗之间：搭档站在战斗时的位置，对面是下一场的敌人。 */
function Ahead({
  session: s,
  index,
  gain = 0,
  onOpen,
  className,
  goals,
  children,
}: {
  session: Session;
  index: number;
  /** 将要回复的生命。 */
  gain?: number;
  onOpen: OpenSheet;
  className?: string;
  /** 进化条件，选定路线之前才有。 */
  goals?: ReactNode;
  /** 场景里的摆设；矮屏放不下时不画。 */
  children?: ReactNode;
}) {
  const form = formOf(s);
  const foes = s.plan[index];
  const names = foes.map((id) => ENEMIES[id].name).join('、');
  return (
    <View stage={index} className={className}>
      {({ width, height }) => {
        const roomy = height > 180;
        const ally = allyRoom({ width, height: height * 1.3 });
        const foe = Math.round(
          Math.max(52, Math.min(170, height - 124, width * (foes.length > 1 ? 0.26 : 0.4))),
        );
        return (
          <>
            <TopBar index={index} onOpen={onOpen}>
              <span className="tl-round" aria-label={`下一场：${names}`}>
                {/* 矮屏放不下敌人的立绘，改成头像。 */}
                {roomy ? '下一场' : foes.map((id, i) => <Head key={i} id={id} size={24} />)}
              </span>
            </TopBar>
            {roomy && (
              <>
                {children}
                <div className="tl-ahead">
                  {foes.map((id, i) => (
                    <Sprite key={i} id={id} size={foe} zoom={1.4} />
                  ))}
                </div>
              </>
            )}
            <div className="tl-ally">
              <span className="tl-figure" style={{ width: ally, height: ally }}>
                <span>
                  <Sprite id={form} size={ally} zoom={2} flip />
                </span>
              </span>
              <span className="tl-plate">
                {goals}
                <span className="tl-plate-name">
                  <strong>{FORM_NAMES[form]}</strong>
                  <span>
                    {gain > 0 && <em>＋{gain}</em>}
                    {s.hp}
                    <small>/{s.maxHp}</small>
                  </span>
                </span>
                <Bar value={s.hp} after={s.hp + gain} max={s.maxHp} />
              </span>
            </div>
          </>
        );
      }}
    </View>
  );
}

const Wins = ({ save }: { save: SaveData }) => (
  <span className="tl-wins">
    <Icon name="trophy" label="通关" />
    {save.wins}/{save.runs}
  </span>
);

/** 机身上的说明屏。 */
const Screen = ({ children }: { children: ReactNode }) => (
  <div className="tl-lcd is-tall" aria-live="polite">
    {children}
  </div>
);

export function TitlePage({
  save,
  onPartner,
  onStart,
  onOpen,
}: {
  save: SaveData;
  onPartner: (id: PartnerId) => void;
  onStart: () => void;
  onOpen: (sheet: 'help' | 'settings') => void;
}) {
  return (
    <div className="tl-page">
      <View stage={0} className="is-title">
        {({ width, height }) => (
          <>
            <UpdateNotice />
            <h1 className="tl-logo" data-text="数码旅途">
              数码旅途
            </h1>
            <Duo
              label="搭档"
              options={PARTNER_IDS.map((id) => ({ ...PARTNERS[id], id, form: id }))}
              picked={save.partner}
              size={Math.round(Math.max(96, Math.min(290, height - 210, width * 0.68)))}
              flip
              onPick={onPartner}
            />
          </>
        )}
      </View>
      <section className="tl-body">
        <button type="button" className="tl-button is-main is-big" onClick={onStart}>
          出发
        </button>
        <div className="tl-row">
          <button type="button" className="tl-button" onClick={() => onOpen('help')}>
            <Icon name="help" size={16} /> 玩法
          </button>
          <button type="button" className="tl-button" onClick={() => onOpen('settings')}>
            <Icon name="gear" size={16} /> 设置
          </button>
        </div>
        <p className="tl-foot">
          {save.runs > 0 && <Wins save={save} />}
          <OfflineStatus />
        </p>
      </section>
    </div>
  );
}

/** 途中的进化条件：点一枚小牌，说明屏上写出条件。 */
function useGoals(s: Session) {
  const [goal, setGoal] = useState<RouteId | null>(null);
  return {
    clear: () => setGoal(null),
    text: goal && <GoalText id={goal} done={growth(s.records, goal)} />,
    chips: (onTap: () => void) =>
      !s.route && (
        <Goals
          partner={s.partner}
          records={s.records}
          active={goal}
          onTap={(id) => {
            onTap();
            setGoal(id === goal ? null : id);
          }}
        />
      ),
  };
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
  const goals = useGoals(s);
  const show = (id: string) => {
    goals.clear();
    setLook(id);
  };
  const upgrade = (id: string) => !!s.loot && baseId(id) === s.loot;
  return (
    <div className="tl-page">
      <Ahead
        session={s}
        index={s.index + 1}
        onOpen={onOpen}
        goals={goals.chips(() => setLook(null))}
      />
      <section className="tl-body">
        <Screen>
          {goals.text ||
            (look ? <CardText id={look} /> : <p className="is-tip is-title">带走哪一张</p>)}
        </Screen>
        <h2>
          敌人牌 <small>只带一张，每场用一次</small>
        </h2>
        <div className="tl-offers" role="group" aria-label="敌人牌">
          {s.loot && <Card id={s.loot} size="l" dim tag="现有" onClick={() => show(s.loot!)} />}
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
                show(id);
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

export function RewardPage({
  session: s,
  onTake,
  onOpen,
}: {
  session: Session;
  /** id 为 null 表示跳过；没有同名牌时 replace 为换掉的牌。 */
  onTake: (id: string | null, replace?: string) => void;
  onOpen: OpenSheet;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [replace, setReplace] = useState<string | null>(null);
  /** 说明屏上的牌：最后点的那一张。 */
  const [look, setLook] = useState<string | null>(null);
  const goals = useGoals(s);
  const total = GAUNTLET[s.index].picks;
  const owned = (id: string) => s.deck.includes(id);
  const swapping = picked !== null && !owned(picked);
  const take = (id: string | null, old?: string) => {
    setPicked(null);
    setReplace(null);
    setLook(null);
    onTake(id, old);
  };
  return (
    <div className="tl-page">
      <Ahead
        session={s}
        index={s.index + 1}
        onOpen={onOpen}
        goals={goals.chips(() => setLook(null))}
      />
      <section className="tl-body">
        <Screen>
          {goals.text ? (
            goals.text
          ) : look ? (
            <CardText id={look} />
          ) : (
            <p className="is-tip is-title">
              选一张牌{total > 1 && <small>{`${total - s.picks + 1}/${total}`}</small>}
            </p>
          )}
        </Screen>
        <div className="tl-offers" role="group" aria-label="奖励">
          {s.offers.map((id) => {
            const shown = owned(id) ? `${id}+` : id;
            return (
              <Card
                key={id}
                id={shown}
                size="l"
                selected={id === picked}
                dim={picked !== null && id !== picked}
                tag={owned(id) ? '升级' : undefined}
                onClick={() => {
                  goals.clear();
                  setPicked(id);
                  setReplace(null);
                  setLook(shown);
                }}
              />
            );
          })}
        </div>
        <h2 className={swapping ? 'is-tip' : ''}>
          {swapping ? '换掉哪一张' : `牌组 ${s.deck.length}`}
        </h2>
        <DeckGrid
          deck={s.deck}
          selected={replace}
          tag="换掉"
          onPick={(id) => {
            goals.clear();
            if (swapping) setReplace(id);
            setLook(id);
          }}
        />
        <footer className="tl-bottom">
          <button type="button" className="tl-button" onClick={() => take(null)}>
            跳过
          </button>
          <button
            type="button"
            className="tl-button is-main"
            disabled={!picked || (swapping && !replace)}
            onClick={() => picked && take(picked, replace ?? undefined)}
          >
            {picked && !swapping ? '升级' : '换入'}
          </button>
        </footer>
      </section>
    </div>
  );
}

/** 某个进化阶段用在第几场。 */
const stagesOf = (tier: number) =>
  `第 ${GAUNTLET.flatMap((stage, i) => (stage.tier === tier ? [i + 1] : [])).join('、')} 场`;

/** 选进化路线：两条并排，条件没做满的锁着。 */
export function RoutePage({
  session: s,
  onChoose,
  onOpen,
}: {
  session: Session;
  onChoose: (id: RouteId) => void;
  onOpen: OpenSheet;
}) {
  const { routes } = PARTNERS[s.partner];
  const open = openRoutes(s);
  const [picked, setPicked] = useState<RouteId>(open[0]);
  const [look, setLook] = useState<string | null>(null);
  const route = ROUTES[picked];
  const locked = !open.includes(picked);
  // 核心牌排在最前，选定后直接入组。
  const pool = [...route.core, ...poolCards(picked).filter((id) => !route.core.includes(id))];
  return (
    <Forms value={route.forms}>
      <div className="tl-page">
        <View stage={s.index + 1}>
          {({ width, height }) => {
            const size = Math.round(Math.max(56, Math.min(200, height - 132, width * 0.44)));
            return (
              <>
                <TopBar index={s.index + 1} onOpen={onOpen} />
                <h1 className="tl-heading">选一条进化路线</h1>
                <div className="tl-paths" role="group" aria-label="进化路线">
                  {routes.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`${id === picked ? 'is-selected' : ''}${open.includes(id) ? '' : ' is-locked'}`}
                      aria-pressed={id === picked}
                      onClick={() => {
                        setPicked(id);
                        setLook(null);
                      }}
                    >
                      <span className="tl-figure" style={{ width: size, height: size }}>
                        <span>
                          <Sprite id={ROUTES[id].forms[0]} size={size} zoom={2} />
                        </span>
                        {!open.includes(id) && <Icon name="lock" size={24} label="未开放" />}
                      </span>
                      <span className="tl-plate">
                        <strong>{FORM_NAMES[ROUTES[id].forms[0]]}</strong>
                        <GoalMeter id={id} done={growth(s.records, id)} />
                      </span>
                    </button>
                  ))}
                </div>
              </>
            );
          }}
        </View>
        <section className="tl-body">
          <Screen>
            {look ? (
              <CardText id={look} />
            ) : (
              <div className="tl-path">
                <div className="tl-chain">
                  {route.forms.map((form, i) => (
                    <span key={form}>
                      {i > 0 && <Icon name="next" />}
                      <Head id={form} size={32} />
                      <span>
                        {FORM_NAMES[form]}
                        <small>{stagesOf(i + 2)}</small>
                      </span>
                    </span>
                  ))}
                </div>
                {locked ? (
                  <p className="is-bad">
                    <Icon name="lock" /> {route.goal.text(route.goal.count)}才开放
                  </p>
                ) : (
                  <p>
                    <Icon name="spark" label="进化时" />
                    {route.passive(passiveValue(picked, 2))}
                    {route.early && (
                      <span>
                        <Icon name="shield" />早 1 格也算精准
                      </span>
                    )}
                  </p>
                )}
              </div>
            )}
          </Screen>
          <div className="tl-grid">
            {pool.map((id) => (
              <Card
                key={id}
                id={id}
                size="s"
                dim={locked}
                tag={route.core.includes(id) && !locked ? '获得' : undefined}
                selected={id === look}
                onClick={() => setLook(id === look ? null : id)}
              />
            ))}
          </div>
          <footer className="tl-bottom">
            <button
              type="button"
              className="tl-button is-main"
              disabled={locked}
              onClick={() => onChoose(picked)}
            >
              {locked ? '未开放' : `选择${FORM_NAMES[route.forms[0]]}`}
            </button>
          </footer>
        </section>
      </div>
    </Forms>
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
  const [card, setCard] = useState<string | null>(null);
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
        {training && (
          <>
            <Screen>
              {card ? (
                <CardText id={`${card}+`} />
              ) : (
                <p className="is-tip is-title">选一张牌升级</p>
              )}
            </Screen>
            <DeckGrid
              deck={s.deck.filter(upgradable)}
              selected={card}
              show={(id) => `${id}+`}
              onPick={setCard}
            />
          </>
        )}
        <footer className="tl-bottom">
          <button
            type="button"
            className="tl-button is-main"
            disabled={training && !card}
            onClick={() => (training ? card && onTrain(card) : onRest())}
          >
            {!training ? '休息' : card ? `升级${cardDef(card).name}` : '升级'}
          </button>
        </footer>
      </section>
    </div>
  );
}

export function ResultPage({
  session: s,
  save,
  onStart,
  onTitle,
}: {
  session: Session;
  save: SaveData;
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
        {({ width, height }) => {
          const size = Math.round(Math.max(96, Math.min(230, height - 100, width * 0.6)));
          return (
            <>
              <UpdateNotice />
              <h1 className={`tl-outcome ${won ? 'is-won' : 'is-lost'}`}>
                {won ? '通关' : `止步${s.records.at(-1)?.label ?? '途中'}`}
              </h1>
              <span className="tl-figure" style={{ width: size, height: size }}>
                <span>
                  <Sprite id={form} size={size} zoom={2.4} flip />
                </span>
              </span>
            </>
          );
        }}
      </View>
      <section className="tl-body">
        <div className="tl-lcd">
          <p>
            <strong>{FORM_NAMES[form]}</strong>
            {s.route && <span>{ROUTES[s.route].tag}</span>}
          </p>
          <Wins save={save} />
        </div>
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
