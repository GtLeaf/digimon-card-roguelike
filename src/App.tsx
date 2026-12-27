// 游戏根组件：按当前阶段切换页面，并管理存档与菜单、牌组、玩法、设置等弹层。
import { Component, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { BookOpen, Settings } from 'lucide-react';
import {
  BOND_CARRY,
  DELAY_LIMIT,
  HAND_SIZE,
  KEEP_LIMIT,
  PRECISE_BONUS,
  RULES,
} from './game/battle';
import { DECK_SIZE } from './game/content';
import {
  campRest,
  campTrain,
  chooseRoute,
  newSession,
  sessionAct,
  takeReward,
} from './game/session';
import type { Session } from './game/session';
import type { PartnerId } from './game/types';
import { BattleView } from './ui/BattleView';
import { DeckList } from './ui/cards';
import { OfflinePanel } from './ui/OfflinePanel';
import { CampPage, ResultPage, RewardPage, RoutePage, TitlePage } from './ui/pages';
import { loadSave, storeSave } from './ui/save';
import type { SaveData } from './ui/save';
import { Sheet } from './ui/Sheet';
import './ui/game.css';

/** 玩法说明只写通用规则和当前搭档会用到的机制。 */
function Rules({ partner }: { partner: PartnerId }) {
  return (
    <ul className="tl-rules">
      <li>
        <b>时间轴</b> 每回合 6 个时刻。牌在落点结算，途中的敌方行动先发生。
      </li>
      <li>
        <b>同一时刻</b> 你的牌先结算，「迅」除外。
      </li>
      <li>
        <b>精准防御</b> 护盾落在敌人攻击的时刻：护盾＋{PRECISE_BONUS}，羁绊＋1。
      </li>
      <li>
        <b>破绽</b> 韧性削到 0：取消它的下一个行动，本回合伤害＋50%，羁绊＋1。
      </li>
      <li>
        <b>进化</b> 花 {RULES.evolveCost} 羁绊，本回合所有手牌翻到进化面。
      </li>
      {partner === 'guilmon' ? (
        <li>
          <b>灼烧</b> 敌人每次行动前受到等量伤害，再减 1 层。
        </li>
      ) : (
        <>
          <li>
            <b>符印</b> 放在某一刻，到时触发。踩中正要行动的敌人，伤害翻倍。
          </li>
          <li>
            <b>推迟</b> 敌人剩余的行动后移，移出时间轴就取消。每回合最多 {DELAY_LIMIT} 格。
          </li>
        </>
      )}
      <li>
        <b>回合结束</b> 留 {KEEP_LIMIT} 张牌，再抽 {HAND_SIZE} 张。
      </li>
      <li>
        <b>羁绊</b> 每回合＋1，最多带 {BOND_CARRY} 点到下一场。
      </li>
      <li>
        <b>牌组</b> 固定 {DECK_SIZE} 张。新牌换掉旧牌，抽到已有的牌就升级。
      </li>
    </ul>
  );
}

type SheetName = 'menu' | 'deck' | 'help' | 'settings';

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
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    setSave({ ...save, session: newSession(seed, save.partner), runs: save.runs + 1 });
  };
  const toTitle = () => {
    setSave({ ...save, session: null });
    setSheet(null);
  };
  const open = (name: SheetName | null) => {
    setConfirmQuit(false);
    setSheet(name);
  };
  const openDeck = () => open('deck');

  let screen: ReactNode;
  if (!session)
    screen = (
      <TitlePage
        save={save}
        onPartner={(partner) => setSave({ ...save, partner })}
        onStart={start}
        onOpen={open}
      />
    );
  else if (session.phase === 'battle' && session.battle)
    screen = (
      <BattleView
        key={session.index}
        battle={session.battle}
        stageIndex={session.index}
        onAction={(action) => mutate((s) => void sessionAct(s, action))}
        onOpen={open}
      />
    );
  else if (session.phase === 'reward')
    screen = (
      <RewardPage
        session={session}
        onTake={(id, replace) => mutate((s) => void takeReward(s, id, replace))}
        onDeck={openDeck}
      />
    );
  else if (session.phase === 'route')
    screen = (
      <RoutePage session={session} onChoose={(id) => mutate((s) => void chooseRoute(s, id))} />
    );
  else if (session.phase === 'camp')
    screen = (
      <CampPage
        session={session}
        onRest={() => mutate((s) => void campRest(s))}
        onTrain={(id) => mutate((s) => void campTrain(s, id))}
        onDeck={openDeck}
      />
    );
  else screen = <ResultPage session={session} save={save} onStart={start} onTitle={toTitle} />;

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
          <Rules partner={session?.partner ?? save.partner} />
        </Sheet>
      )}
      {sheet === 'settings' && (
        <Sheet title="设置" onClose={() => open(null)}>
          <OfflinePanel />
        </Sheet>
      )}
      {sheet === 'deck' && session && (
        <Sheet title={`牌组 ${session.deck.length}`} onClose={() => open(null)}>
          {session.battle && session.phase === 'battle' && (
            <p className="tl-muted">
              抽牌堆 {session.battle.draw.length} · 弃牌堆 {session.battle.discard.length}
              {session.battle.exhausted.length > 0 &&
                ` · 已用尽 ${session.battle.exhausted.length}`}
            </p>
          )}
          <DeckList deck={session.deck} />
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
        <div className="tl-page">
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
        </div>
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
