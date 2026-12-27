// 战斗之外的流程页面：标题、奖励、进化路线、营地、结算。
import { useState } from 'react';
import type { ReactNode } from 'react';
import { BookOpen, Dumbbell, Heart, Settings, Tent, Trophy } from 'lucide-react';
import {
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
import { campHeal } from '../game/session';
import type { Session } from '../game/session';
import type { PartnerId, RouteId } from '../game/types';
import { BACKDROP } from './BattleView';
import { CardTile, DeckList, MiniCard } from './cards';
import { OfflineStatus, UpdateNotice } from './OfflinePanel';
import type { SaveData } from './save';
import { Sheet } from './Sheet';
import { Sprite } from './Sprite';

/** 页面顶部：立绘在左，标题与一行状态在右。 */
function Heading({
  form,
  title,
  children,
}: {
  form: string;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="tl-heading">
      <Sprite id={form} size={72} />
      <div>
        <h1>{title}</h1>
        {children}
      </div>
    </header>
  );
}

/** 生命与下一场的敌人。 */
function NextUp({ session, index }: { session: Session; index: number }) {
  return (
    <p className="tl-muted">
      <Heart size={12} /> {session.hp}/{session.maxHp}
      <br />
      {GAUNTLET[index].label}：{session.plan[index].map((id) => ENEMIES[id].name).join('、')}
    </p>
  );
}

const DeckLink = ({ session, onOpen }: { session: Session; onOpen: () => void }) => (
  <button type="button" className="tl-link" onClick={onOpen}>
    牌组 {session.deck.length}
  </button>
);

/** 当前搭档平时的样子；选定路线并通关后显示究极体。 */
const formOf = (s: Session, evolved = false) => evolvedForm(s.partner, s.route, evolved ? 3 : 0);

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
      <div className="tl-hero" style={BACKDROP}>
        <Sprite key={save.partner} id={save.partner} size={132} zoom={2} />
      </div>
      <UpdateNotice />
      <h1>数码旅途</h1>
      <p className="tl-muted">
        {GAUNTLET.length} 场战斗
        {save.runs > 0 && ` · 通关 ${save.wins}/${save.runs}`}
      </p>
      <div className="tl-row" role="group" aria-label="搭档">
        {PARTNER_IDS.map((id) => (
          <button
            key={id}
            type="button"
            className={`tl-pick-partner${id === save.partner ? ' is-selected' : ''}`}
            aria-pressed={id === save.partner}
            onClick={() => onPartner(id)}
          >
            <Sprite id={id} size={44} />
            <span>
              <strong>{PARTNERS[id].name}</strong>
              <small>{PARTNERS[id].tag}</small>
            </span>
          </button>
        ))}
      </div>
      <button type="button" className="tl-button tl-button-primary" onClick={onStart}>
        出发
      </button>
      <div className="tl-row">
        <button type="button" className="tl-button" onClick={() => onOpen('help')}>
          <BookOpen size={16} /> 玩法
        </button>
        <button type="button" className="tl-button" onClick={() => onOpen('settings')}>
          <Settings size={16} /> 设置
        </button>
      </div>
      <OfflineStatus />
    </div>
  );
}

export function RewardPage({
  session: s,
  onTake,
  onDeck,
}: {
  session: Session;
  /** id 为 null 表示跳过；没有同名牌时 replace 为换掉的牌。 */
  onTake: (id: string | null, replace?: string) => void;
  onDeck: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const total = GAUNTLET[s.index].picks;
  return (
    <div className="tl-page">
      <Heading form={formOf(s)} title="胜利">
        <NextUp session={s} index={s.index + 1} />
      </Heading>
      <h2>选一张牌{total > 1 && <small>{` ${total - s.picks + 1}/${total}`}</small>}</h2>
      <div className="tl-tiles">
        {s.offers.map((id) => {
          const owned = s.deck.includes(id);
          return (
            <CardTile
              key={id}
              id={owned ? `${id}+` : id}
              label={owned ? '升级' : undefined}
              onPick={() => (owned ? onTake(id) : setPicked(id))}
            />
          );
        })}
      </div>
      <div className="tl-actions">
        <button type="button" className="tl-button" onClick={() => onTake(null)}>
          跳过
        </button>
        <DeckLink session={s} onOpen={onDeck} />
      </div>
      {picked && (
        <Sheet title={`${cardDef(picked).name} 换掉哪张？`} onClose={() => setPicked(null)}>
          <DeckList
            deck={s.deck}
            label="换掉"
            onPick={(replace) => {
              setPicked(null);
              onTake(picked, replace);
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

export function RoutePage({
  session: s,
  onChoose,
}: {
  session: Session;
  onChoose: (id: RouteId) => void;
}) {
  const { routes } = PARTNERS[s.partner];
  const [picked, setPicked] = useState<RouteId>(routes[0]);
  const [card, setCard] = useState<string | null>(null);
  const route = ROUTES[picked];
  // 核心牌排在最前，选定后直接入组。
  const pool = [...route.core, ...poolCards(picked).filter((id) => !route.core.includes(id))];
  return (
    <div className="tl-page">
      <h1>进化路线</h1>
      <div className="tl-row" role="group" aria-label="进化路线">
        {routes.map((id) => (
          <button
            key={id}
            type="button"
            className={`tl-route${id === picked ? ' is-selected' : ''}`}
            aria-pressed={id === picked}
            onClick={() => {
              setPicked(id);
              setCard(null);
            }}
          >
            <Sprite id={ROUTES[id].form} size={92} />
            <strong>{FORM_NAMES[ROUTES[id].form]}</strong>
            <small>{ROUTES[id].tag}</small>
          </button>
        ))}
      </div>
      <p className="tl-route-passive">进化时{route.passive(passiveValue(picked, 2))}</p>
      <div className="tl-pool">
        {pool.map((id) => (
          <MiniCard
            key={id}
            id={id}
            tag={route.core.includes(id) ? '获得' : undefined}
            selected={id === card}
            onClick={() => setCard(id === card ? null : id)}
          />
        ))}
      </div>
      <div className="tl-pool-info">{card ? <CardTile id={card} /> : <p>点牌看说明</p>}</div>
      <div className="tl-actions">
        <button
          type="button"
          className="tl-button tl-button-primary"
          onClick={() => onChoose(picked)}
        >
          选择{FORM_NAMES[route.form]}
        </button>
      </div>
    </div>
  );
}

export function CampPage({
  session: s,
  onRest,
  onTrain,
  onDeck,
}: {
  session: Session;
  onRest: () => void;
  onTrain: (id: string) => void;
  onDeck: () => void;
}) {
  const [training, setTraining] = useState(false);
  return (
    <div className="tl-page">
      <Heading form={formOf(s)} title="营地">
        <NextUp session={s} index={s.index} />
      </Heading>
      <button type="button" className="tl-option" onClick={onRest}>
        <Tent size={20} />
        <span>
          <strong>休息</strong>
          <small>＋{campHeal(s, 'rest')} 生命</small>
        </span>
      </button>
      <button type="button" className="tl-option" onClick={() => setTraining(true)}>
        <Dumbbell size={20} />
        <span>
          <strong>特训</strong>
          <small>＋{campHeal(s, 'train')} 生命，升级一张牌</small>
        </span>
      </button>
      <DeckLink session={s} onOpen={onDeck} />
      {training && (
        <Sheet title="升级哪张？" onClose={() => setTraining(false)}>
          <DeckList
            deck={s.deck.filter(upgradable)}
            show={(id) => `${id}+`}
            label="升级"
            onPick={onTrain}
          />
        </Sheet>
      )}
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
  return (
    <div className="tl-page">
      <UpdateNotice />
      <Heading
        form={formOf(s, won)}
        title={
          won ? (
            <>
              <Trophy size={22} /> 通关
            </>
          ) : (
            `止步${s.records.at(-1)?.label ?? '途中'}`
          )
        }
      >
        <p className="tl-muted">
          {PARTNERS[s.partner].name}
          {s.route && ` · ${ROUTES[s.route].tag}`}
          <br />
          通关 {save.wins}/{save.runs}
        </p>
      </Heading>
      <table className="tl-records">
        <thead>
          <tr>
            <th>战斗</th>
            <th>失血</th>
            <th>回合</th>
            <th>精准</th>
            <th>破绽</th>
          </tr>
        </thead>
        <tbody>
          {s.records.map((record, index) => (
            <tr key={index} className={record.won ? '' : 'is-lost'}>
              <td>{record.label}</td>
              <td>{record.hpLost}</td>
              <td>{record.rounds}</td>
              <td>{record.precise}</td>
              <td>{record.breaks}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="tl-actions">
        <button type="button" className="tl-button tl-button-primary" onClick={onStart}>
          再来一局
        </button>
        <button type="button" className="tl-link" onClick={onTitle}>
          回到标题
        </button>
      </div>
    </div>
  );
}
