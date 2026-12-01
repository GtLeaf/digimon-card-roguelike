import { lazy, Suspense } from 'react';
import type { Action, Partner, Save } from '../game/types';
import { AbandonView } from './AbandonView';
import type { Pile } from './DeckViewer';
import { DeckViewer } from './DeckViewer';
import { EvolutionTree } from './EvolutionTree';
import { HelpView } from './HelpView';
import { ItemCodex } from './ItemCodex';
import { Modal } from './Modal';
import { SettingsView } from './SettingsView';
import type { ModalKind } from './TopBar';

const CollectionView = lazy(() =>
  import('./CollectionView').then((module) => ({ default: module.CollectionView })),
);
const Codex = lazy(() => import('./Codex').then((module) => ({ default: module.Codex })));

interface GameModalsProps {
  modal: ModalKind | null;
  state: Save;
  homePartner: Partner;
  treeForm: string | null;
  deckPile: Pile;
  transferLocked: boolean;
  updating: boolean;
  send: (action: Action) => void;
  onClose: () => void;
  onOpenTree: (form?: string) => void;
  onUpdate: () => void;
  onRestore: (raw: string, expectedRaw: string | null) => Promise<void>;
  onAbandon: () => void;
}

export function GameModals({
  modal,
  state,
  homePartner,
  treeForm,
  deckPile,
  transferLocked,
  updating,
  send,
  onClose,
  onOpenTree,
  onUpdate,
  onRestore,
  onAbandon,
}: GameModalsProps) {
  const run = state.run;
  const isActive = !!run && run.screen !== 'result';
  return (
    <>
      {modal === 'deck' && run && (
        <Modal title={`卡组与牌堆 · ${run.deck.length} 张`} onClose={onClose} wide>
          <DeckViewer key={deckPile} run={run} initialPile={deckPile} />
        </Modal>
      )}
      {modal === 'collection' && (
        <Modal title="扫描与伙伴图鉴" onClose={onClose}>
          <Suspense
            fallback={
              <p className="modal-note" role="status">
                正在加载伙伴图鉴…
              </p>
            }
          >
            <CollectionView run={run} meta={state.meta} send={send} onTree={() => onOpenTree()} />
          </Suspense>
        </Modal>
      )}
      {modal === 'items' && (
        <Modal title="道具图鉴" onClose={onClose} wide>
          <ItemCodex run={isActive ? run : null} />
        </Modal>
      )}
      {modal === 'codex' && (
        <Modal title="数码图鉴" onClose={onClose} wide>
          <Suspense
            fallback={
              <p className="modal-note" role="status">
                正在加载数码图鉴…
              </p>
            }
          >
            <Codex meta={state.meta} run={isActive ? run : null} onOpenTree={onOpenTree} />
          </Suspense>
        </Modal>
      )}
      {modal === 'tree' && (
        <Modal title="进化路线与条件" onClose={onClose} wide>
          <EvolutionTree
            key={treeForm ?? 'tree'}
            run={isActive ? run : null}
            initialPartner={homePartner}
            initialForm={treeForm ?? undefined}
            meta={state.meta}
            onAction={send}
          />
        </Modal>
      )}
      {modal === 'help' && (
        <Modal title="驯兽师手册" onClose={onClose}>
          <HelpView />
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal title="旅途设置" onClose={onClose}>
          <SettingsView
            state={state}
            send={send}
            locked={transferLocked}
            updating={updating}
            onUpdate={onUpdate}
            onRestore={onRestore}
          />
        </Modal>
      )}
      {modal === 'abandon' && (
        <Modal title="结束这段旅途？" onClose={onClose}>
          <AbandonView onCancel={onClose} onConfirm={onAbandon} />
        </Modal>
      )}
    </>
  );
}
