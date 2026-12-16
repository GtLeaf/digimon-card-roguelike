import { lazy, Suspense } from 'react';
import { Coins, Heart, Layers } from 'lucide-react';
import { CHAPTERS } from '../game/data';
import type { Action, Meta, Run } from '../game/types';
import type { ModalKind } from '../components/common/TopBar';
import type { Pile } from '../components/journey/DeckViewer';
import { EvolutionTracker } from '../components/journey/EvolutionTree';
import { JourneySidebar } from '../components/journey/JourneySidebar';
import { PartnerSidebar } from '../components/journey/PartnerSidebar';
import type { BattleMotion, QueueAction } from '../hooks/useBattleQueue';
import { BattleScreen } from '../screens/BattleScreen';
import { BlessingScreen } from '../screens/BlessingScreen';
import { CampScreen } from '../screens/CampScreen';
import { EventScreen } from '../screens/EventScreen';
import { EvolutionScreen } from '../screens/EvolutionScreen';
import { RestScreen } from '../screens/RestScreen';
import { ResultScreen } from '../screens/ResultScreen';
import { RewardScreen } from '../screens/RewardScreen';
import { ShopScreen } from '../screens/ShopScreen';
import { TreasureScreen } from '../screens/TreasureScreen';

const ExplorationMap = lazy(() =>
  import('../components/journey/ExplorationMap').then((module) => ({
    default: module.ExplorationMap,
  })),
);

/** 旅途中的三栏布局：左侧章节进度、中间按 run.screen 切换的当前界面、右侧搭档信息。 */
export function GameView({
  run: r,
  meta,
  send,
  saveError,
  motion,
  battleBusy,
  queueAction,
  openDeck,
  openModal,
  onHome,
}: {
  run: Run;
  meta: Meta;
  send: (action: Action) => void;
  saveError: string;
  motion: BattleMotion | null;
  battleBusy: boolean;
  queueAction: QueueAction;
  openDeck: (pile?: Pile) => void;
  openModal: (modal: ModalKind) => void;
  onHome: () => void;
}) {
  const b = r.battle;
  const chapter = CHAPTERS[Math.floor(r.row / r.chapterRows)];
  return (
    <main className="game-layout">
      <JourneySidebar run={r} onTree={() => openModal('tree')} onHome={onHome} />
      <section className={`game-main ${r.screen === 'battle' ? 'is-battle' : ''}`}>
        <div className="run-status">
          <div className="status-chapter">
            <span className="eyebrow">CHAPTER 0{Math.floor(r.row / r.chapterRows) + 1}</span>
            <b>{r.screen === 'battle' ? `第 ${b?.turn ?? 1} 回合` : chapter.name}</b>
          </div>
          <div className="run-resources">
            <span title="生命">
              <Heart size={16} />
              {r.hp}
              <small>/{r.maxHp}</small>
            </span>
            <span title="金币">
              <Coins size={16} />
              {r.gold}
            </span>
            <button aria-label="查看牌组" onClick={() => openDeck()}>
              <Layers size={17} />
              <span>卡组</span> {r.deck.length}
            </button>
          </div>
        </div>
        <EvolutionTracker run={r} meta={meta} onOpen={() => openModal('tree')} />
        {r.screen === 'map' && (
          <Suspense
            fallback={
              <p className="modal-note" role="status">
                正在加载探索地图…
              </p>
            }
          >
            <ExplorationMap
              run={r}
              onEnter={(id) => send({ type: 'node', id })}
              onTree={() => openModal('tree')}
            />
          </Suspense>
        )}
        {r.screen === 'battle' && b && (
          <BattleScreen
            run={r}
            battle={b}
            theme={chapter.theme}
            motion={motion}
            battleBusy={battleBusy}
            queueAction={queueAction}
            send={send}
            openDeck={openDeck}
            onHelp={() => openModal('help')}
          />
        )}
        {r.screen === 'reward' && r.reward && (
          <RewardScreen key={r.currentNode?.id} run={r} meta={meta} onAction={send} />
        )}
        {r.screen === 'blessing' && <BlessingScreen run={r} send={send} />}
        {r.screen === 'camp' && <CampScreen key={r.currentNode?.id} run={r} onAction={send} />}
        {r.screen === 'rest' && <RestScreen run={r} send={send} />}
        {r.screen === 'shop' && <ShopScreen key={r.currentNode?.id} run={r} onAction={send} />}
        {r.screen === 'event' && (
          <EventScreen key={r.currentNode?.id} run={r} meta={meta} onAction={send} />
        )}
        {r.screen === 'treasure' && <TreasureScreen run={r} send={send} />}
        {r.screen === 'evolution' && (
          <EvolutionScreen run={r} meta={meta} send={send} onDeck={() => openDeck()} />
        )}
        {r.screen === 'result' && (
          <ResultScreen run={r} onHome={onHome} onCollection={() => openModal('collection')} />
        )}
      </section>
      <PartnerSidebar run={r} saveError={saveError} onCollection={() => openModal('collection')} />
    </main>
  );
}
