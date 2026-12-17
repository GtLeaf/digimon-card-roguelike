// 游戏根组件：标题页、战斗、战后奖励、营地、结算，以及玩法说明、牌组、设置等弹层。
import { Component, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { BookOpen, Heart, Settings, Tent, Trophy, X } from 'lucide-react';
import { BOND_CARRY, EVOLVE_COST } from './game/battle';
import { CARDS, ENEMIES, FORMS, GAUNTLET } from './game/content';
import {
  campRest,
  campTrim,
  MIN_DECK,
  newSession,
  restAmount,
  rewardOffers,
  sessionAct,
  takeReward,
} from './game/session';
import type { Session } from './game/session';
import type { Action } from './game/types';
import { BACKDROP, BattleView } from './ui/BattleView';
import { OfflinePanel, OfflineStatus, UpdateNotice } from './ui/OfflinePanel';
import { Sprite } from './ui/Sprite';
import { loadSave, storeSave } from './ui/save';
import type { SaveData } from './ui/save';
import './ui/game.css';

const enemyNames = (ids: string[]) => ids.map((id) => ENEMIES[id].name).join('、');

function CardTile({
  id,
  count,
  onPick,
  label,
}: {
  id: string;
  count?: number;
  onPick?: () => void;
  label?: string;
}) {
  const def = CARDS[id];
  const body = (
    <>
      <span className="tl-card-time">{def.time}</span>
      <span className="tl-tile-main">
        <strong>
          {def.name}
          {count && count > 1 ? ` ×${count}` : ''}
        </strong>
        <small>{def.text}</small>
      </span>
      {label && <em>{label}</em>}
    </>
  );
  return onPick ? (
    <button type="button" className={`tl-tile tl-card-${def.kind}`} onClick={onPick}>
      {body}
    </button>
  ) : (
    <div className={`tl-tile tl-card-${def.kind}`}>{body}</div>
  );
}

function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="tl-sheet-backdrop" onClick={onClose}>
      <div
        className="tl-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <strong>{title}</strong>
          <button type="button" className="tl-icon-button" onClick={onClose}>
            <X size={18} />
            <span className="tl-sr">关闭</span>
          </button>
        </header>
        <div className="tl-sheet-body">{children}</div>
      </div>
    </div>
  );
}

function Rules() {
  return (
    <ul className="tl-rules">
      <li>
        <b>时间轴</b> 每回合 6 个时刻。牌在落点结算，途中的敌方行动先发生。
      </li>
      <li>
        <b>同一时刻</b> 你的牌先结算，「迅」除外。
      </li>
      <li>
        <b>精准防御</b> 护盾落在敌人攻击的时刻：护盾 ×1.5，羁绊＋1。
      </li>
      <li>
        <b>破绽</b> 韧性削到 0：取消它的下一个行动，本回合伤害＋50%，羁绊＋1。
      </li>
      <li>
        <b>属性</b> 疫苗 → 病毒 → 数据 → 疫苗，克制时削韧翻倍。
      </li>
      <li>
        <b>灼烧</b> 敌人行动前受到等量伤害，再减 1 层。
      </li>
      <li>
        <b>进化</b> 花 {EVOLVE_COST}{' '}
        羁绊：打断敌方下一个行动，免费用一次形态技。每回合付维持费，付不起就退化。
      </li>
      <li>
        <b>回合结束</b> 保留 2 张牌，再抽 5 张；羁绊最多带走 {BOND_CARRY} 点。
      </li>
    </ul>
  );
}

function DeckList({
  deck,
  onPick,
  label,
}: {
  deck: string[];
  onPick?: (index: number) => void;
  label?: string;
}) {
  if (onPick)
    return (
      <div className="tl-tiles">
        {deck.map((id, index) => (
          <CardTile key={index} id={id} onPick={() => onPick(index)} label={label} />
        ))}
      </div>
    );
  const counts = new Map<string, number>();
  for (const id of deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  return (
    <div className="tl-tiles">
      {[...counts].map(([id, count]) => (
        <CardTile key={id} id={id} count={count} />
      ))}
    </div>
  );
}

function Page({
  children,
  form = 'guilmon',
  hero = false,
}: {
  children: ReactNode;
  form?: string;
  /** 标题页：搭档站在区域背景前，占据上半屏。 */
  hero?: boolean;
}) {
  return (
    <div className={`tl-page${hero ? ' tl-page-hero' : ''}`}>
      {hero ? (
        <div className="tl-hero" style={BACKDROP}>
          <Sprite id={form} size={176} />
        </div>
      ) : (
        <Sprite id={form} size={96} />
      )}
      {children}
    </div>
  );
}

type SheetName = 'menu' | 'deck' | 'help' | 'trim' | 'settings';

function Game() {
  const [save, setSave] = useState<SaveData>(loadSave);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  useEffect(() => setSaveFailed(!storeSave(save)), [save]);
  const session = save.session;

  const mutate = (change: (s: Session) => void) => {
    if (!session) return;
    const next = structuredClone(session);
    change(next);
    const cleared = next.phase === 'won' && session.phase !== 'won';
    setSave({ ...save, session: next, wins: save.wins + (cleared ? 1 : 0) });
  };
  const start = () => {
    setSheet(null);
    setSave({
      ...save,
      session: newSession((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0),
      runs: save.runs + 1,
    });
  };
  const toTitle = () => {
    setSave({ ...save, session: null });
    setSheet(null);
  };
  const open = (name: SheetName | null) => {
    setConfirmQuit(false);
    setSheet(name);
  };

  let screen: ReactNode;
  if (!session) {
    screen = (
      <Page hero>
        <UpdateNotice />
        <h1>数码旅途</h1>
        <p className="tl-muted">
          黄昏街区 · {GAUNTLET.length} 场战斗
          {save.runs > 0 && ` · 通关 ${save.wins}/${save.runs}`}
        </p>
        <button type="button" className="tl-button tl-button-primary" onClick={start}>
          出发
        </button>
        <div className="tl-row">
          <button type="button" className="tl-button" onClick={() => open('help')}>
            <BookOpen size={16} /> 玩法
          </button>
          <button type="button" className="tl-button" onClick={() => open('settings')}>
            <Settings size={16} /> 设置
          </button>
        </div>
        <OfflineStatus />
      </Page>
    );
  } else if (session.phase === 'battle' && session.battle) {
    screen = (
      <BattleView
        battle={session.battle}
        stageIndex={session.index}
        onAction={(action: Action) => mutate((s) => void sessionAct(s, action))}
        onOpen={open}
      />
    );
  } else if (session.phase === 'reward') {
    const next = GAUNTLET[session.index + 1];
    const offers = rewardOffers(session);
    screen = (
      <Page form={FORMS[0].id}>
        <h1>胜利</h1>
        <p className="tl-muted">
          <Heart size={12} /> {session.hp}/{session.maxHp} · 下一场 {next.label}：
          {enemyNames(session.plan[session.index + 1].enemies)}
        </p>
        <h2>选一张牌</h2>
        <div className="tl-tiles">
          {offers.map((id) => (
            <CardTile key={id} id={id} onPick={() => mutate((s) => void takeReward(s, id))} />
          ))}
        </div>
        <button
          type="button"
          className="tl-button"
          onClick={() => mutate((s) => void takeReward(s, null))}
        >
          跳过
        </button>
        <button type="button" className="tl-link" onClick={() => open('deck')}>
          牌组 {session.deck.length}
        </button>
      </Page>
    );
  } else if (session.phase === 'camp') {
    const heal = Math.min(restAmount(session), session.maxHp - session.hp);
    screen = (
      <Page>
        <h1>营地</h1>
        <p className="tl-muted">
          <Heart size={12} /> {session.hp}/{session.maxHp} · 下一场 {GAUNTLET[session.index].label}
          ：{enemyNames(session.plan[session.index].enemies)}
        </p>
        <button type="button" className="tl-option" onClick={() => mutate((s) => void campRest(s))}>
          <Tent size={20} />
          <span>
            <strong>休息</strong>
            <small>＋{heal} 生命</small>
          </span>
        </button>
        <button
          type="button"
          className="tl-option"
          disabled={session.deck.length <= MIN_DECK}
          onClick={() => open('trim')}
        >
          <X size={20} />
          <span>
            <strong>精简</strong>
            <small>移除一张牌</small>
          </span>
        </button>
        <button type="button" className="tl-link" onClick={() => open('deck')}>
          牌组 {session.deck.length}
        </button>
      </Page>
    );
  } else {
    const won = session.phase === 'won';
    screen = (
      <Page form={won ? FORMS[1].id : FORMS[0].id}>
        <UpdateNotice />
        <h1>
          {won ? (
            <>
              <Trophy size={22} /> 通关
            </>
          ) : (
            `止步${session.records[session.records.length - 1]?.label ?? '途中'}`
          )}
        </h1>
        <table className="tl-records">
          <thead>
            <tr>
              <th>战斗</th>
              <th>失血</th>
              <th>回合</th>
            </tr>
          </thead>
          <tbody>
            {session.records.map((record, index) => (
              <tr key={index} className={record.won ? '' : 'is-lost'}>
                <td>{record.label}</td>
                <td>{record.hpLost}</td>
                <td>{record.rounds}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="tl-muted">
          通关 {save.wins}/{save.runs}
        </p>
        <button type="button" className="tl-button tl-button-primary" onClick={start}>
          再来一局
        </button>
        <button type="button" className="tl-link" onClick={toTitle}>
          回到标题
        </button>
      </Page>
    );
  }

  return (
    <div className="tl-app">
      {saveFailed && (
        <p className="tl-warning" role="alert">
          进度无法保存到本机
        </p>
      )}
      {screen}
      {sheet === 'help' && (
        <Sheet title="玩法说明" onClose={() => open(null)}>
          <Rules />
        </Sheet>
      )}
      {sheet === 'settings' && (
        <Sheet title="设置" onClose={() => open(null)}>
          <OfflinePanel />
        </Sheet>
      )}
      {sheet === 'deck' && session && (
        <Sheet title={`牌组 · ${session.deck.length} 张`} onClose={() => open(null)}>
          {session.battle && session.phase === 'battle' && (
            <p className="tl-muted">
              抽牌堆 {session.battle.draw.length} · 弃牌堆 {session.battle.discard.length} · 耗竭{' '}
              {session.battle.exhausted.length}
            </p>
          )}
          <DeckList deck={session.deck} />
        </Sheet>
      )}
      {sheet === 'trim' && session && (
        <Sheet title="移除哪一张？" onClose={() => open(null)}>
          <DeckList
            deck={session.deck}
            label="移除"
            onPick={(index) => {
              mutate((s) => void campTrim(s, index));
              open(null);
            }}
          />
        </Sheet>
      )}
      {sheet === 'menu' && (
        <Sheet title="菜单" onClose={() => open(null)}>
          <button type="button" className="tl-button" onClick={() => open('help')}>
            <BookOpen size={16} /> 玩法说明
          </button>
          <button type="button" className="tl-button" onClick={() => open('settings')}>
            <Settings size={16} /> 设置
          </button>
          <button
            type="button"
            className="tl-button tl-button-danger"
            onClick={() => (confirmQuit ? toTitle() : setConfirmQuit(true))}
          >
            {confirmQuit ? '确认放弃' : '放弃本局'}
          </button>
        </Sheet>
      )}
    </div>
  );
}

/** 存档与新版本规则对不上导致界面出错时，给玩家一条不必清浏览器数据的退路。 */
class Recover extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="tl-app">
        <Page>
          <h1>这一局与当前版本不兼容</h1>
          <button
            type="button"
            className="tl-button tl-button-primary"
            onClick={() => {
              storeSave({ ...loadSave(), session: null });
              this.setState({ failed: false });
            }}
          >
            回到标题
          </button>
        </Page>
      </div>
    );
  }
}

export default function App() {
  return (
    <Recover>
      <Game />
    </Recover>
  );
}
