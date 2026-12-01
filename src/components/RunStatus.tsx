import { Coins, Heart, Layers } from 'lucide-react';
import type { Run } from '../game/types';

export function RunStatus({
  run,
  chapterName,
  onOpenDeck,
}: {
  run: Run;
  chapterName: string;
  onOpenDeck: () => void;
}) {
  return (
    <div className="run-status">
      <div className="status-chapter">
        <span className="eyebrow">CHAPTER 0{Math.floor(run.row / run.chapterRows) + 1}</span>
        <b>{run.screen === 'battle' ? `第 ${run.battle?.turn ?? 1} 回合` : chapterName}</b>
      </div>
      <div className="run-resources">
        <span title="生命">
          <Heart size={16} />
          {run.hp}
          <small>/{run.maxHp}</small>
        </span>
        <span title="金币">
          <Coins size={16} />
          {run.gold}
        </span>
        <button aria-label="查看牌组" onClick={onOpenDeck}>
          <Layers size={17} />
          <span>卡组</span> {run.deck.length}
        </button>
      </div>
    </div>
  );
}
