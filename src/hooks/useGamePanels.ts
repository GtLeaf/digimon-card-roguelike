import { useCallback, useState } from 'react';
import type { Pile } from '../components/DeckViewer';
import type { ModalKind } from '../components/TopBar';

export function useGamePanels() {
  const [modal, setModal] = useState<ModalKind | null>(null);
  // 从图鉴跳转进化树时定位到该形态；关闭弹窗后清除。
  const [treeForm, setTreeForm] = useState<string | null>(null);
  const [deckPile, setDeckPile] = useState<Pile>('deck');

  const closeModal = useCallback(() => {
    setModal(null);
    setTreeForm(null);
  }, []);
  const openDeck = useCallback((pile: Pile = 'deck') => {
    setDeckPile(pile);
    setModal('deck');
  }, []);
  const openTree = useCallback((form?: string) => {
    setTreeForm(form ?? null);
    setModal('tree');
  }, []);

  return { modal, treeForm, deckPile, setModal, closeModal, openDeck, openTree };
}
