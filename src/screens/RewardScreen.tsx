import { ArrowRight, Box, Check, Coins } from 'lucide-react';
import { ENEMIES, RELICS, asset } from '../game/data';
import type { Action, Card, Meta, Run } from '../game/types';
import { GameCard } from '../components/common/GameCard';
import { JourneyHeader } from '../components/journey/JourneyPanel';
import { ROUTE_DATA } from '../game/evolution';

type NodeProps = { run: Run; onAction: (action: Action) => void };
const sample = (id: string): Card => ({ uid: id, id, upgraded: false });

export function RewardScreen({ run, meta, onAction }: NodeProps & { meta: Meta }) {
  const reward = run.reward;
  if (!reward) return null;
  return (
    <div className="journey-screen reward-screen">
      <JourneyHeader icon={<Check />} title="漂亮的配合。" eyebrow="CONNECTION RESTORED">
        点选一张卡牌直接加入牌组，也可以跳过。
      </JourneyHeader>
      <div className="reward-badges">
        <span>
          <Coins size={16} />＋{reward.gold} 金币
        </span>
        {reward.relic && (
          <span>
            <Box size={16} />
            {RELICS[reward.relic].name}
          </span>
        )}
      </div>
      {reward.relic && <p className="journey-hint">{RELICS[reward.relic].text}</p>}
      <div className="activity-reward">
        {reward.gains?.map((gain) => (
          <span key={gain}>{gain}</span>
        ))}
        {reward.unlocks?.map((id) => (
          <strong key={id}>永久解锁：{ROUTE_DATA[id].name}</strong>
        ))}
      </div>
      <div className="reward-card-row" aria-label="战斗奖励卡牌">
        {reward.cards.map((id) => (
          <div key={id}>
            <GameCard
              run={run}
              card={sample(id)}
              onClick={() => onAction({ type: 'reward', card: id })}
            />
          </div>
        ))}
      </div>
      {reward.scans.length > 0 && (
        <details className="journey-scan-details">
          <summary>
            扫描与伙伴 · {reward.scans.length} 份资料已保存
            {reward.scans.some(
              (scan) =>
                ENEMIES[scan.id].support && scan.after === 100 && !meta.partners.includes(scan.id),
            )
              ? ' · 有伙伴可转化'
              : ''}
          </summary>
          <div className="scan-results">
            {reward.scans.map((scan) => (
              <div key={scan.id}>
                <img src={asset(scan.id)} alt="" />
                <div>
                  <b>{ENEMIES[scan.id].name}</b>
                  <span>
                    扫描 {scan.before}% → {scan.after}%
                  </span>
                  <progress max={100} value={scan.after} />
                </div>
                {ENEMIES[scan.id].support &&
                scan.after === 100 &&
                !meta.partners.includes(scan.id) ? (
                  <button
                    className="secondary"
                    onClick={() => onAction({ type: 'convert', id: scan.id })}
                  >
                    转化伙伴
                  </button>
                ) : (
                  <span className="scan-note">
                    {meta.partners.includes(scan.id)
                      ? '已转化'
                      : scan.after === 100
                        ? '资料完整'
                        : '数据已保存'}
                  </span>
                )}
              </div>
            ))}
          </div>
        </details>
      )}
      <footer className="journey-bottom-bar">
        <span>卡组 {run.deck.length} 张 · 点牌领取</span>
        <button className="secondary" onClick={() => onAction({ type: 'reward' })}>
          跳过卡牌，继续
          <ArrowRight size={15} />
        </button>
      </footer>
    </div>
  );
}
