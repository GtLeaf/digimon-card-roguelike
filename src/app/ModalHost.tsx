import { lazy, Suspense } from 'react';
import type { Action, Partner, Save } from '../game/types';
import { ItemCodex } from '../components/codex/ItemCodex';
import { Modal } from '../components/common/Modal';
import type { ModalKind } from '../components/common/TopBar';
import { DeckViewer } from '../components/journey/DeckViewer';
import type { Pile } from '../components/journey/DeckViewer';
import { EvolutionTree } from '../components/journey/EvolutionTree';
import { AbandonView } from '../components/menu/AbandonView';
import { HelpView } from '../components/menu/HelpView';
import { SettingsView } from '../components/menu/SettingsView';

const CollectionView = lazy(() =>
  import('../components/codex/CollectionView').then((module) => ({
    default: module.CollectionView,
  })),
);
const Codex = lazy(() =>
  import('../components/codex/Codex').then((module) => ({ default: module.Codex })),
);

/**
 * 全局弹窗：卡组、图鉴、进化树、说明、设置与放弃旅途。同一时间只显示一个。
 * 每个弹窗以 modal 为 key，切换时重新挂载，与原先各自独立渲染的行为一致（焦点与滚动位置重置）。
 */
export function ModalHost({
  modal,
  state,
  send,
  onClose,
  openModal,
  deckPile,
  treeForm,
  openTree,
  homePartner,
  transferLocked,
  updating,
  onUpdate,
  onRestore,
  onAbandon,
}: {
  modal: ModalKind | null;
  state: Save;
  send: (action: Action) => void;
  onClose: () => void;
  openModal: (modal: ModalKind) => void;
  deckPile: Pile;
  /** 进化树打开时定位的形态（从图鉴跳转）。 */
  treeForm: string | null;
  openTree: (form: string) => void;
  homePartner: Partner;
  transferLocked: boolean;
  updating: boolean;
  onUpdate: () => void;
  onRestore: (raw: string, expectedRaw: string | null) => Promise<void>;
  onAbandon: () => void;
}) {
  const r = state.run;
  const isActive = !!r && r.screen !== 'result';
  switch (modal) {
    case 'deck':
      return r ? (
        <Modal key={modal} title={`卡组与牌堆 · ${r.deck.length} 张`} onClose={onClose} wide>
          <DeckViewer key={deckPile} run={r} initialPile={deckPile} />
        </Modal>
      ) : null;
    case 'collection':
      return (
        <Modal key={modal} title="扫描与伙伴图鉴" onClose={onClose}>
          <Suspense
            fallback={
              <p className="modal-note" role="status">
                正在加载伙伴图鉴…
              </p>
            }
          >
            <CollectionView
              run={r}
              meta={state.meta}
              send={send}
              onTree={() => openModal('tree')}
            />
          </Suspense>
        </Modal>
      );
    case 'items':
      return (
        <Modal key={modal} title="道具图鉴" onClose={onClose} wide>
          <ItemCodex run={isActive ? r : null} />
        </Modal>
      );
    case 'codex':
      return (
        <Modal key={modal} title="数码图鉴" onClose={onClose} wide>
          <Suspense
            fallback={
              <p className="modal-note" role="status">
                正在加载数码图鉴…
              </p>
            }
          >
            <Codex meta={state.meta} run={isActive ? r : null} onOpenTree={openTree} />
          </Suspense>
        </Modal>
      );
    case 'tree':
      return (
        <Modal key={modal} title="进化路线与条件" onClose={onClose} wide>
          <EvolutionTree
            key={treeForm ?? 'tree'}
            run={isActive ? r : null}
            initialPartner={homePartner}
            initialForm={treeForm ?? undefined}
            meta={state.meta}
            onAction={send}
          />
        </Modal>
      );
    case 'help':
      return (
        <Modal key={modal} title="驯兽师手册" onClose={onClose}>
          <HelpView />
        </Modal>
      );
    case 'settings':
      return (
        <Modal key={modal} title="旅途设置" onClose={onClose}>
          <SettingsView
            state={state}
            send={send}
            locked={transferLocked}
            updating={updating}
            onUpdate={onUpdate}
            onRestore={onRestore}
          />
        </Modal>
      );
    case 'abandon':
      return (
        <Modal key={modal} title="结束这段旅途？" onClose={onClose}>
          <AbandonView onCancel={onClose} onConfirm={onAbandon} />
        </Modal>
      );
    default:
      return null;
  }
}
