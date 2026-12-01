import { lazy, Suspense, useCallback, useEffect, useReducer, useState } from 'react';
import { X } from 'lucide-react';
import { GameModals } from './components/GameModals';
import { HomeScreen } from './components/HomeScreen';
import { offlineLabel } from './components/OfflineSettings';
import { TopBar } from './components/TopBar';
import { CHAPTERS } from './game/data';
import { reduceGame } from './game/engine';
import { commitImport } from './game/saveTransfer';
import { loadSave, SAVE_KEY, writeSave } from './game/storage';
import type { Action, Partner } from './game/types';
import { useBattleQueue } from './hooks/useBattleQueue';
import { useGamePanels } from './hooks/useGamePanels';
import { activateUpdate, dismissUpdate, ensureSingleWindow, useOffline } from './pwa/offline';
import { GameScreen } from './screens/GameScreen';

const SupportCutIn = lazy(() =>
  import('./components/SupportCutIn').then((module) => ({ default: module.SupportCutIn })),
);

export default function App() {
  const [generation, setGeneration] = useState(0);
  return <GameApp key={generation} onRestored={() => setGeneration((value) => value + 1)} />;
}

function GameApp({ onRestored }: { onRestored: () => void }) {
  const [initial] = useState(loadSave);
  const [state, dispatch] = useReducer(reduceGame, initial.save);
  const [saveError, setSaveError] = useState(initial.error);
  const [screen, setScreen] = useState<'home' | 'game'>(() =>
    initial.save.run && initial.save.run.screen !== 'result' ? 'game' : 'home',
  );
  const [homePartner, setHomePartner] = useState<Partner>(initial.save.run?.partner ?? 'guilmon');
  const { modal, treeForm, deckPile, setModal, closeModal, openDeck, openTree } = useGamePanels();
  const [audio] = useState<{ current: AudioContext | null }>(() => ({ current: null }));
  const run = state.run;
  const offline = useOffline();
  const [offlineNoticeDismissed, setOfflineNoticeDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState('');

  useEffect(() => {
    if (initial.error && state === initial.save) return;
    setSaveError(writeSave(state));
  }, [state, initial]);
  useEffect(() => {
    document.body.classList.toggle('reduce-motion', state.settings.reducedMotion);
  }, [state.settings.reducedMotion]);

  const send = useCallback(
    (action: Action) => {
      if (updating) return;
      if (state.settings.sound) {
        try {
          audio.current ??= new AudioContext();
          void audio.current.resume();
          const osc = audio.current.createOscillator(),
            gain = audio.current.createGain();
          osc.connect(gain);
          gain.connect(audio.current.destination);
          osc.type = 'sine';
          osc.frequency.value = action.type === 'play' ? 440 : 620;
          gain.gain.setValueAtTime(0.035, audio.current.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, audio.current.currentTime + 0.12);
          osc.start();
          osc.stop(audio.current.currentTime + 0.13);
        } catch {
          setSaveError('声音无法播放，游戏仍可继续。');
        }
      }
      dispatch(action);
      if (action.type === 'start') setScreen('game');
    },
    [state.settings.sound, audio, updating],
  );
  const { motion, floatingNumber, battleBusy, queueAction, supportCutIn, finishSupportCutIn } =
    useBattleQueue(state, dispatch, send);
  const transferLocked = run?.screen === 'battle' || battleBusy;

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

  const chapter = run ? CHAPTERS[Math.floor(run.row / run.chapterRows)] : CHAPTERS[0];

  return (
    <div className="app-shell">
      {supportCutIn && (
        <Suspense fallback={null}>
          <SupportCutIn cutIn={supportCutIn} onComplete={finishSupportCutIn} />
        </Suspense>
      )}
      <TopBar
        showDeck={screen === 'home' && !!run}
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
      {saveError && (
        <div className="save-warning" role="alert">
          {saveError}
        </div>
      )}
      {updateError && (
        <div className="save-warning" role="alert">
          {updateError}
        </div>
      )}
      {screen === 'home' &&
        offline.status !== 'unavailable' &&
        !(offline.status === 'ready' && offlineNoticeDismissed) && (
          <div className="save-warning offline-notice" role="status">
            <span>
              {offlineLabel(offline.status)}
              {offline.status === 'ready' ? ' · 断网后也能重新打开' : ' · 请保持联网'}
              {offline.message && ` · ${offline.message}`}
            </span>
            {offline.status === 'ready' && (
              <button
                type="button"
                className="icon-btn"
                aria-label="隐藏离线提示"
                onClick={() => setOfflineNoticeDismissed(true)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      {offline.needRefresh && !offline.dismissed && (
        <div className="save-warning" role="status">
          <p>
            新版本已准备好。{transferLocked ? '战斗结束后可保存并更新。' : '可保存进度后更新。'}
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={dismissUpdate}>
              稍后
            </button>
            <button
              className="primary"
              disabled={transferLocked || updating}
              onClick={() => void updateGame()}
            >
              {updating ? '正在保存并更新' : '保存并更新'}
            </button>
          </div>
        </div>
      )}
      {screen === 'home' ? (
        <HomeScreen
          run={run}
          meta={state.meta}
          partner={homePartner}
          onSelect={setHomePartner}
          onStart={start}
          onContinue={() => setScreen('game')}
          onOpen={(panel) => (panel === 'deck' ? openDeck() : setModal(panel))}
        />
      ) : (
        run && (
          <GameScreen
            run={run}
            meta={state.meta}
            chapterName={chapter.name}
            chapterTheme={chapter.theme}
            saveError={saveError}
            motion={motion}
            battleBusy={battleBusy}
            queueAction={queueAction}
            send={send}
            openDeck={openDeck}
            onHelp={() => setModal('help')}
            onTree={() => openTree()}
            onHome={() => setScreen('home')}
            onCollection={() => setModal('collection')}
          />
        )
      )}
      <GameModals
        modal={modal}
        state={state}
        homePartner={homePartner}
        treeForm={treeForm}
        deckPile={deckPile}
        transferLocked={transferLocked}
        updating={updating}
        send={send}
        onClose={closeModal}
        onOpenTree={openTree}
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
