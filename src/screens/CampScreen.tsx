import { useState } from 'react';
import { ArrowRight, GitBranch, Heart, Tent, Zap } from 'lucide-react';
import { hasEvolutionOpportunity } from '../game/evolution';
import type { Action, Run } from '../game/types';
import { Sprite } from '../components/common/Sprite';
import {
  CardChoicePanel,
  JourneyHeader,
  JourneyPanel,
  JourneyResources,
} from '../components/journey/JourneyPanel';

type NodeProps = { run: Run; onAction: (action: Action) => void };

export function CampScreen({ run, onAction }: NodeProps) {
  const [mode, setMode] = useState<'upgrade' | 'heal' | null>(null),
    heal = Math.min(run.maxHp - run.hp, Math.ceil(run.maxHp * 0.3));
  const cards = run.deck.filter((card) => !card.upgraded);
  return (
    <div className="journey-screen camp-screen">
      <JourneyHeader icon={<Tent />} title="在这里，喘口气。" eyebrow="REST / RECONNECT">
        选择一项行动，完成后继续旅程。
      </JourneyHeader>
      <JourneyResources run={run} />
      <div className="journey-camp-partner">
        <Sprite id={run.form} size={116} />
        <p>
          搭档正期待你的决定。<small>预览或取消不会消耗营地行动。</small>
        </p>
      </div>
      <div className="option-list">
        <button className="option" disabled={!heal} onClick={() => setMode('heal')}>
          <Heart />
          <span>
            <strong>休息与修复</strong>
            <small>
              {heal
                ? `实际回复 ${heal} 生命 · ${run.hp} → ${run.hp + heal}/${run.maxHp}`
                : '生命已满，无需恢复'}
            </small>
          </span>
          <ArrowRight />
        </button>
        <button className="option" disabled={!cards.length} onClick={() => setMode('upgrade')}>
          <Zap />
          <span>
            <strong>练习卡片抽换</strong>
            <small>
              {cards.length ? `强化本局的一张卡牌 · ${cards.length} 张可选` : '全部卡牌已强化'}
            </small>
          </span>
          <ArrowRight />
        </button>
        {hasEvolutionOpportunity(run) && (
          <button className="option" onClick={() => onAction({ type: 'campEvolution' })}>
            <GitBranch />
            <span>
              <strong>补上进化</strong>
              <small>查看满足条件的下一阶段形态 · 确认进化消耗行动</small>
            </span>
            <ArrowRight />
          </button>
        )}
      </div>
      <footer className="journey-bottom-bar">
        <span>本次可完成一项行动</span>
        <button className="secondary" onClick={() => onAction({ type: 'continue' })}>
          离开营地
          <ArrowRight size={16} />
        </button>
      </footer>
      {mode === 'upgrade' && (
        <CardChoicePanel
          run={run}
          cards={cards}
          mode="upgrade"
          title="选择一张牌强化"
          onClose={() => setMode(null)}
          onConfirm={(uid) => onAction({ type: 'camp', mode: 'upgrade', uid })}
        />
      )}
      {mode === 'heal' && (
        <JourneyPanel
          title="休息与修复"
          onClose={() => setMode(null)}
          footer={
            <>
              <p className="journey-action-note">完成后消耗本次营地行动并继续旅程</p>
              <div>
                <button className="secondary" onClick={() => setMode(null)}>
                  取消
                </button>
                <button
                  className="primary"
                  onClick={() => onAction({ type: 'camp', mode: 'heal' })}
                >
                  休息 · 回复 {heal} 生命
                </button>
              </div>
            </>
          }
        >
          <div className="journey-item-detail">
            <Heart size={34} />
            <h3>
              生命 {run.hp} → {run.hp + heal}/{run.maxHp}
            </h3>
            <p>实际回复 {heal} 生命。</p>
          </div>
        </JourneyPanel>
      )}
    </div>
  );
}
