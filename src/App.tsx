import { lazy, Suspense, useCallback, useEffect, useReducer, useState } from 'react';
import { reduceGame } from './game/engine';
import { loadSave, SAVE_KEY, writeSave } from './game/storage';
import type { Action, Partner } from './game/types';
import type { Pile } from './components/journey/DeckViewer';
import { TopBar } from './components/common/TopBar';
import type { ModalKind } from './components/common/TopBar';
import { useBattleQueue } from './hooks/useBattleQueue';
import { activateUpdate, ensureSingleWindow } from './pwa/offline';
import { commitImport } from './game/saveTransfer';
import { AppNotices } from './app/AppNotices';
import { GameView } from './app/GameView';
import { ModalHost } from './app/ModalHost';
import { useActionSound } from './app/useActionSound';
// 首页在旅途界面之后引入，保持各组件样式在打包结果中的原有先后顺序。
import { HomeScreen } from './screens/HomeScreen';

const SupportCutIn = lazy(() =>
  import('./components/battle/SupportCutIn').then((module) => ({ default: module.SupportCutIn })),
);

export default function App() {
  const [generation, setGeneration] = useState(0);
  return <GameApp key={generation} onRestored={() => setGeneration((value) => value + 1)} />;
}

/** 存档状态、界面切换与弹窗状态的唯一持有者；具体界面见 app/GameView 与 app/ModalHost。 */
function GameApp({ onRestored }: { onRestored: () => void }) {
  const [initial] = useState(loadSave);
  const [state, dispatch] = useReducer(reduceGame, initial.save);
  const [saveError, setSaveError] = useState(initial.error);
  const [screen, setScreen] = useState<'home' | 'game'>(() =>
    initial.save.run && initial.save.run.screen !== 'result' ? 'game' : 'home',
  );
  const [homePartner, setHomePartner] = useState<Partner>(initial.save.run?.partner ?? 'guilmon');
  const [modal, setModal] = useState<ModalKind | null>(null);
  // 从图鉴跳转进化树时定位到该形态；关闭弹窗后清除。
  const [treeForm, setTreeForm] = useState<string | null>(null);
  const [deckPile, setDeckPile] = useState<Pile>('deck');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const r = state.run;

  useEffect(() => {
    if (initial.error && state === initial.save) return;
    setSaveError(writeSave(state));
  }, [state, initial]);
  useEffect(() => {
    document.body.classList.toggle('reduce-motion', state.settings.reducedMotion);
  }, [state.settings.reducedMotion]);

  const playSound = useActionSound(state.settings.sound, setSaveError);
  const send = useCallback(
    (action: Action) => {
      if (updating) return;
      playSound(action);
      dispatch(action);
      if (action.type === 'start') setScreen('game');
    },
    [playSound, updating],
  );
  const { motion, floatingNumber, battleBusy, queueAction, supportCutIn, finishSupportCutIn } =
    useBattleQueue(state, dispatch, send);
  const transferLocked = r?.screen === 'battle' || battleBusy;
  async function updateGame() {
    if (transferLocked || updating) return;
    setUpdating(true);
    setUpdateError('');
    try {
      await ensureSingleWindow();
      if (initial.error && state === initial.save)
        throw new Error('当前存档未能读取，请先备份原记录或导入有效存档，再更新。');
      const error = writeSave(state);
      if (error) throw new Error(error);
      await activateUpdate();
    } catch (reason) {
      setUpdateError(reason instanceof Error ? reason.message : '暂时无法更新，当前旅途仍可继续。');
      setUpdating(false);
    }
  }
  async function restoreGame(raw: string, expectedRaw: string | null) {
    if (transferLocked || updating) throw new Error('请在战斗结束后导入存档。');
    await ensureSingleWindow();
    commitImport(raw, expectedRaw);
    // 整个对局组件重新挂载，清理原行动队列并从新存档初始化。
    onRestored();
  }

  function start(partner: Partner) {
    if (initial.error) {
      try {
        const original = localStorage.getItem(SAVE_KEY);
        if (original) localStorage.setItem(`${SAVE_KEY}-recovery-${Date.now()}`, original);
      } catch {
        setSaveError('旧存档备份失败。');
        return;
      }
    }
    send({ type: 'start', partner });
  }
  const closeModal = useCallback(() => {
    setModal(null);
    setTreeForm(null);
  }, []);
  function openDeck(pile: Pile = 'deck') {
    setDeckPile(pile);
    setModal('deck');
  }

  return (
    <div className="app-shell">
      {supportCutIn && (
        <Suspense fallback={null}>
          <SupportCutIn cutIn={supportCutIn} onComplete={finishSupportCutIn} />
        </Suspense>
      )}
      <TopBar
        showDeck={screen === 'home' && !!r}
        partnerCount={state.meta.partners.length}
        onHome={() => setScreen('home')}
        onOpenDeck={() => openDeck()}
        onOpenModal={setModal}
      />
      {floatingNumber && (
        <output
          key={floatingNumber.key}
          className={`battle-number ${floatingNumber.kind} ${floatingNumber.amount === 0 ? 'blocked' : ''}`}
          style={{ left: floatingNumber.left, top: floatingNumber.top }}
          aria-live="assertive"
        >
          {floatingNumber.kind === 'heal' ? '+' : '−'}
          {floatingNumber.amount}
        </output>
      )}
      <AppNotices
        saveError={saveError}
        updateError={updateError}
        showOffline={screen === 'home'}
        transferLocked={transferLocked}
        updating={updating}
        onUpdate={() => void updateGame()}
      />
      {screen === 'home' ? (
        <HomeScreen
          run={r}
          meta={state.meta}
          partner={homePartner}
          onSelect={setHomePartner}
          onStart={start}
          onContinue={() => setScreen('game')}
          onOpen={(panel) => (panel === 'deck' ? openDeck() : setModal(panel))}
        />
      ) : (
        r && (
          <GameView
            run={r}
            meta={state.meta}
            send={send}
            saveError={saveError}
            motion={motion}
            battleBusy={battleBusy}
            queueAction={queueAction}
            openDeck={openDeck}
            openModal={setModal}
            onHome={() => setScreen('home')}
          />
        )
      )}
      <ModalHost
        modal={modal}
        state={state}
        send={send}
        onClose={closeModal}
        openModal={setModal}
        deckPile={deckPile}
        treeForm={treeForm}
        openTree={(form) => {
          setTreeForm(form);
          setModal('tree');
        }}
        homePartner={homePartner}
        transferLocked={transferLocked}
        updating={updating}
        onUpdate={() => void updateGame()}
        onRestore={restoreGame}
        onAbandon={() => {
          send({ type: 'abandon' });
          setModal(null);
          setScreen('home');
        }}
      />
    </div>
  );
}
