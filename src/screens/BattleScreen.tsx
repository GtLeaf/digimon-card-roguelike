import { enemyIntents } from '../game/engine';
import type { Action, Battle, Run } from '../game/types';
import type { Pile } from '../components/DeckViewer';
import { BattleControls } from '../components/battle/BattleControls';
import { BattleStage } from '../components/battle/BattleStage';
import { CopyCardModal } from '../components/battle/CopyCardModal';
import { useBattleInteractions } from '../hooks/useBattleInteractions';
import type { BattleMotion, QueueAction } from '../hooks/useBattleQueue';

export function BattleScreen({
  run,
  battle,
  theme,
  motion,
  battleBusy,
  queueAction,
  send,
  openDeck,
  onHelp,
}: {
  run: Run;
  battle: Battle;
  theme: string;
  motion: BattleMotion | null;
  battleBusy: boolean;
  queueAction: QueueAction;
  send: (action: Action) => void;
  openDeck: (pile: Pile) => void;
  onHelp: () => void;
}) {
  const plans = enemyIntents(run);
  const incoming = battle.enemies
    .filter((enemy) => enemy.hp > 0)
    .reduce((total, enemy) => {
      const plan = plans.get(enemy.uid)!;
      return total + plan.damage * plan.hits;
    }, 0);
  const {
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
  } = useBattleInteractions({ run, battle, battleBusy, queueAction, send });

  return (
    <div className="battle-view">
      <BattleStage
        run={run}
        battle={battle}
        theme={theme}
        motion={motion}
        plans={plans}
        incoming={incoming}
        activeEnemy={activeEnemy}
        battleLocked={battleLocked}
        onTarget={setTarget}
        onBurst={() => dispatchAction({ type: 'burst' })}
      />
      <BattleControls
        run={run}
        battle={battle}
        activeCard={activeCard}
        selected={selected}
        battleLocked={battleLocked}
        copyBlocked={copyBlocked}
        openDeck={openDeck}
        onHelp={onHelp}
        onCard={selectCard}
        onPlay={playSelectedCard}
        onSupport={() => queue({ type: 'support', target: activeEnemy?.uid }, 'effect')}
        onPotion={() => queue({ type: 'potion' }, 'effect')}
        onEndTurn={() => dispatchAction({ type: 'beginEnemyTurn' })}
      />
      {copyOpen && activeCard && (
        <CopyCardModal
          run={run}
          battle={battle}
          activeCard={activeCard}
          battleLocked={battleLocked}
          copyBlocked={copyBlocked}
          onClose={() => setCopyOpen(false)}
          onConfirm={confirmCopy}
        />
      )}
    </div>
  );
}
