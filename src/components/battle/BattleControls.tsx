import { ArrowRight, CircleHelp, Flame, Heart, ScanLine, Shield, Swords, Zap } from 'lucide-react';
import { CARDS, ENEMIES, MAX_COPIES_PER_TURN } from '../../game/data';
import { playCost } from '../../game/engine';
import type { Battle, Card, Run } from '../../game/types';
import type { Pile } from '../DeckViewer';
import { AttributeLabel } from '../AttributeLabel';
import { GameCard } from '../GameCard';

const SUPPORT_HINTS: Record<string, string> = {
  mushmon: '虚弱目标',
  picodevimon: '8 点伤害',
  hagurumon: '+10 护盾',
  impmon: '斩杀 8/14',
  leomon: '群体虚弱',
  andromon: '+12 护盾',
  gotsumon: '+2 蓄能',
  betamon: '抽 2 张牌',
  lopmon: '清故障/回 6 血',
};

interface BattleControlsProps {
  run: Run;
  battle: Battle;
  activeCard: Card | undefined;
  selected: string | null;
  battleLocked: boolean;
  copyBlocked: boolean;
  openDeck: (pile: Pile) => void;
  onHelp: () => void;
  onCard: (uid: string) => void;
  onPlay: () => void;
  onSupport: () => void;
  onPotion: () => void;
  onEndTurn: () => void;
}

export function BattleControls({
  run,
  battle,
  activeCard,
  selected,
  battleLocked,
  copyBlocked,
  openDeck,
  onHelp,
  onCard,
  onPlay,
  onSupport,
  onPotion,
  onEndTurn,
}: BattleControlsProps) {
  return (
    <>
      <div className="combat-info">
        <span>
          <Shield size={14} />
          护盾 {battle.block}
        </span>
        {battle.strength > 0 && (
          <span>
            <Swords size={14} />
            力量 {battle.strength}
          </span>
        )}
        {battle.nextAttackBonus > 0 && (
          <span title="本回合下一张攻击牌一次性增加总伤害，回合结束后消失。">
            <Swords size={14} />
            下次攻击＋{battle.nextAttackBonus}
          </span>
        )}
        {battle.selfCostThisTurn && (
          <span title="本回合已主动自损，可触发暗黑汲取的回血。">
            <Heart size={14} />
            已自损
          </span>
        )}
        {battle.charge > 0 && (
          <span>
            <Zap size={14} />
            蓄能 {battle.charge}
          </span>
        )}
        {battle.devour > 0 && (
          <span>
            <Flame size={14} />
            噬能 {battle.devour}/6
          </span>
        )}
        <button className="text-btn" onClick={onHelp}>
          状态说明
          <CircleHelp size={13} />
        </button>
      </div>
      <div className="hand-heading">
        <span>
          <span className="energy-gem">{battle.energy}</span>行动力
          <small>每回合恢复 3 点</small>
        </span>
        <span className="pile-info">
          <button onClick={() => openDeck('draw')}>抽牌 {battle.draw.length}</button>
          <button onClick={() => openDeck('discard')}>弃牌 {battle.discard.length}</button>
          <button onClick={() => openDeck('exhaust')}>耗竭 {battle.exhaust.length}</button>
        </span>
      </div>
      <div className="hand">
        {battle.hand.map((card) => (
          <GameCard
            run={run}
            key={card.uid}
            card={card}
            selected={selected === card.uid}
            disabled={battleLocked}
            onClick={() => onCard(card.uid)}
          />
        ))}
        {!battle.hand.length && <p className="empty-hand">手牌已用尽，结束回合抽取新牌。</p>}
      </div>
      {copyBlocked && (
        <p className="enemy-mechanic" role="status">
          {battle.copyUses >= MAX_COPIES_PER_TURN
            ? '本回合复制次数已用完，下一回合恢复。'
            : '手中暂无可复制目标，请先抽牌或选择其他牌。'}
        </p>
      )}
      <div className="battle-actions">
        <button
          className="support-btn"
          disabled={battleLocked || battle.supportUsed}
          onClick={onSupport}
        >
          <ScanLine size={17} />
          <span>
            {ENEMIES[run.support]?.name ?? '应急防御'}
            {ENEMIES[run.support] && <AttributeLabel id={run.support} />}
            <small>
              {battle.supportUsed
                ? run.support === 'default'
                  ? '已耗尽 · 营地恢复'
                  : '本场已使用'
                : (SUPPORT_HINTS[run.support] ?? '+8 护盾')}
            </small>
          </span>
        </button>
        <button
          className="potion-btn"
          disabled={battleLocked || !run.potions || run.hp >= run.maxHp}
          onClick={onPotion}
          aria-label={`使用恢复磁盘，剩余${run.potions}个`}
        >
          <Heart size={18} />
          <b>{run.potions}</b>
        </button>
        <div className="turn-buttons">
          <button
            className="secondary use-card"
            disabled={
              !activeCard ||
              battleLocked ||
              copyBlocked ||
              playCost(run, activeCard) > battle.energy
            }
            onClick={onPlay}
            aria-label={activeCard ? `使用 ${CARDS[activeCard.id].name}` : '选择卡片后使用'}
          >
            <Zap size={16} />
            使用
          </button>
          <button className="primary end-turn" disabled={battleLocked} onClick={onEndTurn}>
            结束回合
            <ArrowRight size={17} />
          </button>
        </div>
      </div>
    </>
  );
}
