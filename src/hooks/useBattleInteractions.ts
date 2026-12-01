import { useState } from 'react';
import { CARDS, MAX_COPIES_PER_TURN, cardDefinition, copyCandidates } from '../game/data';
import { cardTarget, playCost } from '../game/engine';
import type { Action, Battle, Run } from '../game/types';
import type { QueueAction } from './useBattleQueue';

interface BattleInteractionsOptions {
  run: Run;
  battle: Battle;
  battleBusy: boolean;
  queueAction: QueueAction;
  send: (action: Action) => void;
}

// 只管理战斗界面的临时选择与动作入口；正式结算和动画时序仍由 reducer 与队列负责。
export function useBattleInteractions({
  run,
  battle,
  battleBusy,
  queueAction,
  send,
}: BattleInteractionsOptions) {
  const [selected, setSelected] = useState<string | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const activeCard = battle.hand.find((card) => card.uid === selected);
  const activeEnemy =
    battle.enemies.find((enemy) => enemy.uid === target && enemy.hp > 0) ??
    battle.enemies.find((enemy) => enemy.hp > 0);
  const battleLocked = battleBusy || battle.enemyTurnIndex !== null;
  const copyBlocked = Boolean(
    !!activeCard &&
    CARDS[activeCard.id].special === 'copy' &&
    (battle.copyUses >= MAX_COPIES_PER_TURN ||
      (cardDefinition(activeCard).copyChoice &&
        !copyCandidates(battle.hand, activeCard.uid).length)),
  );

  const dispatchAction = (action: Action) => {
    setSelected(null);
    send(action);
  };
  const queue = (
    action: Action,
    actor: Parameters<QueueAction>[1],
    enemyIds: string[] = [],
    playerHit = false,
  ) => {
    setSelected(null);
    queueAction(action, actor, enemyIds, playerHit);
  };

  function playSelectedCard() {
    if (!activeCard || battleLocked || copyBlocked || playCost(run, activeCard) > battle.energy)
      return;
    const definition = cardDefinition(activeCard);
    if (definition.special === 'copy' && definition.copyChoice) {
      setCopyOpen(true);
      return;
    }
    const canHit =
      !!definition.damage ||
      ['detonate', 'markburst', 'shieldhit', 'cannon'].includes(definition.special ?? '');
    const enemyIds = canHit
      ? definition.all
        ? battle.enemies.filter((enemy) => enemy.hp > 0).map((enemy) => enemy.uid)
        : activeEnemy
          ? [cardTarget(run, definition, activeEnemy.uid)!.uid]
          : []
      : [];
    queue({ type: 'play', uid: activeCard.uid, target: activeEnemy?.uid }, 'player', enemyIds);
  }

  const selectCard = (uid: string) => {
    if (selected === uid) playSelectedCard();
    else setSelected(uid);
  };
  const confirmCopy = (copyUid: string) => {
    if (!activeCard || battleLocked || copyBlocked) return;
    setCopyOpen(false);
    queue(
      {
        type: 'play',
        uid: activeCard.uid,
        target: activeEnemy?.uid,
        copyUid,
      },
      'effect',
    );
  };

  return {
    selected,
    copyOpen,
    activeCard,
    activeEnemy,
    battleLocked,
    copyBlocked,
    setTarget,
    setCopyOpen,
    selectCard,
    playSelectedCard,
    confirmCopy,
    dispatchAction,
    queue,
  };
}
