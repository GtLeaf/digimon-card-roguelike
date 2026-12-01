import { lazy, Suspense } from 'react';
import type { Pile } from '../components/DeckViewer';
import { EvolutionTracker } from '../components/EvolutionTree';
import { JourneySidebar } from '../components/JourneySidebar';
import { PartnerSidebar } from '../components/PartnerSidebar';
import { RunStatus } from '../components/RunStatus';
import { StoryEventView } from '../components/StoryEvent';
import type { Action, Meta, Run } from '../game/types';
import type { BattleMotion, QueueAction } from '../hooks/useBattleQueue';
import { BattleScreen } from './BattleScreen';
import { BlessingScreen } from './BlessingScreen';
import { CampView } from './CampScreen';
import { EvolutionScreen } from './EvolutionScreen';
import { RestScreen } from './RestScreen';
import { ResultScreen } from './ResultScreen';
import { RewardView } from './RewardScreen';
import { ShopView } from './ShopScreen';
import { TreasureScreen } from './TreasureScreen';

const ExplorationMap = lazy(() =>
  import('../components/ExplorationMap').then((module) => ({ default: module.ExplorationMap })),
);

interface GameScreenProps {
  run: Run;
  meta: Meta;
  chapterName: string;
  chapterTheme: string;
  saveError: string;
  motion: BattleMotion | null;
  battleBusy: boolean;
  queueAction: QueueAction;
  send: (action: Action) => void;
  openDeck: (pile?: Pile) => void;
  onHelp: () => void;
  onTree: () => void;
  onHome: () => void;
  onCollection: () => void;
}

export function GameScreen({
  run,
  meta,
  chapterName,
  chapterTheme,
  saveError,
  motion,
  battleBusy,
  queueAction,
  send,
  openDeck,
  onHelp,
  onTree,
  onHome,
  onCollection,
}: GameScreenProps) {
  const battle = run.battle;
  return (
    <main className="game-layout">
      <JourneySidebar run={run} onTree={onTree} onHome={onHome} />
      <section className={`game-main ${run.screen === 'battle' ? 'is-battle' : ''}`}>
        <RunStatus run={run} chapterName={chapterName} onOpenDeck={() => openDeck()} />
        <EvolutionTracker run={run} meta={meta} onOpen={onTree} />
        {run.screen === 'map' && (
          <Suspense
            fallback={
              <p className="modal-note" role="status">
                正在加载探索地图…
              </p>
            }
          >
            <ExplorationMap
              run={run}
              onEnter={(id) => send({ type: 'node', id })}
              onTree={onTree}
            />
          </Suspense>
        )}
        {run.screen === 'battle' && battle && (
          <BattleScreen
            run={run}
            battle={battle}
            theme={chapterTheme}
            motion={motion}
            battleBusy={battleBusy}
            queueAction={queueAction}
            send={send}
            openDeck={openDeck}
            onHelp={onHelp}
          />
        )}
        {run.screen === 'reward' && run.reward && (
          <RewardView key={run.currentNode?.id} run={run} meta={meta} onAction={send} />
        )}
        {run.screen === 'blessing' && <BlessingScreen run={run} send={send} />}
        {run.screen === 'camp' && <CampView key={run.currentNode?.id} run={run} onAction={send} />}
        {run.screen === 'rest' && <RestScreen run={run} send={send} />}
        {run.screen === 'shop' && <ShopView key={run.currentNode?.id} run={run} onAction={send} />}
        {run.screen === 'event' && (
          <StoryEventView key={run.currentNode?.id} run={run} meta={meta} onAction={send} />
        )}
        {run.screen === 'treasure' && <TreasureScreen run={run} send={send} />}
        {run.screen === 'evolution' && (
          <EvolutionScreen run={run} meta={meta} send={send} onDeck={() => openDeck()} />
        )}
        {run.screen === 'result' && (
          <ResultScreen run={run} onHome={onHome} onCollection={onCollection} />
        )}
      </section>
      <PartnerSidebar run={run} saveError={saveError} onCollection={onCollection} />
    </main>
  );
}
