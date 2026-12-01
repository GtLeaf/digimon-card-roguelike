import { copyCandidates } from '../../game/data';
import type { Battle, Card, Run } from '../../game/types';
import { GameCard } from '../GameCard';
import { Modal } from '../Modal';

interface CopyCardModalProps {
  run: Run;
  battle: Battle;
  activeCard: Card;
  battleLocked: boolean;
  copyBlocked: boolean;
  onClose: () => void;
  onConfirm: (uid: string) => void;
}

export function CopyCardModal({
  run,
  battle,
  activeCard,
  battleLocked,
  copyBlocked,
  onClose,
  onConfirm,
}: CopyCardModalProps) {
  return (
    <Modal title="选择复制目标" onClose={onClose} wide>
      <p className="modal-note">
        选择手中一张可复制牌。复制品继承强化并耗竭，取消不消耗费用；每回合合计最多2次。
      </p>
      <div className="deck-grid">
        {copyCandidates(battle.hand, activeCard.uid).map((card) => (
          <GameCard
            key={card.uid}
            card={card}
            run={run}
            compact
            onClick={() => {
              if (!battleLocked && !copyBlocked) onConfirm(card.uid);
            }}
          />
        ))}
      </div>
    </Modal>
  );
}
