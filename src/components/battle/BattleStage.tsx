import { Crosshair, Flame, ScanLine, Shield, Sparkles, Swords } from 'lucide-react';
import { BRANCHES, ENEMIES, FORM_NAMES } from '../../game/data';
import { enemyCountdown, enemyEnrage } from '../../game/engine';
import { EVOLUTIONS } from '../../game/evolution';
import { attributeText } from '../../game/attributes';
import type { Battle, Enemy, Intent, Run } from '../../game/types';
import type { BattleMotion } from '../../hooks/useBattleQueue';
import { AttributeLabel } from '../AttributeLabel';
import { Health } from '../Health';
import { SceneDecor } from '../SceneDecor';
import { Sprite } from '../Sprite';

interface BattleStageProps {
  run: Run;
  battle: Battle;
  theme: string;
  motion: BattleMotion | null;
  plans: ReadonlyMap<string, Intent>;
  incoming: number;
  activeEnemy: Enemy | undefined;
  battleLocked: boolean;
  onTarget: (uid: string) => void;
  onBurst: () => void;
}

export function BattleStage({
  run,
  battle,
  theme,
  motion,
  plans,
  incoming,
  activeEnemy,
  battleLocked,
  onTarget,
  onBurst,
}: BattleStageProps) {
  return (
    <>
      <div className={`battle-stage ${theme}`}>
        <SceneDecor theme={theme} />
        <div className="battle-topline">
          <span>
            <Crosshair size={13} />
            {run.currentNode?.kind === 'boss'
              ? '首领战'
              : run.currentNode?.kind === 'elite'
                ? '精英遭遇'
                : '数码遭遇'}
          </span>
          <span>
            {battle.enemyTurnIndex !== null
              ? '敌方行动中'
              : `攻击合计 ${incoming} · 点击敌人选目标`}
          </span>
        </div>
        <div className="enemies">
          {battle.enemies.map((enemy) => {
            const plan = plans.get(enemy.uid)!;
            const countdown = enemyCountdown(run, enemy);
            return (
              <button
                key={enemy.uid}
                className={`enemy ${enemy.hp <= 0 ? 'defeated' : ''} ${activeEnemy?.uid === enemy.uid ? 'targeted' : ''} ${motion?.actor === 'enemy' && motion.enemyIds.includes(enemy.uid) && motion.phase === 'windup' ? 'acting' : ''} ${motion?.actor === 'player' && motion.enemyIds.includes(enemy.uid) && motion.phase === 'impact' ? 'taking-hit' : ''}`}
                onClick={() => onTarget(enemy.uid)}
                disabled={enemy.hp <= 0 || battleLocked}
                aria-label={`选择目标 ${ENEMIES[enemy.id].name} · ${attributeText(enemy.id)} · ${plan.name} ${plan.damage * plan.hits}伤害 · ${plan.detail}`}
              >
                <span className={`enemy-intent ${plan.type}`} title={plan.detail}>
                  {plan.type === 'attack' ? (
                    <Swords size={14} />
                  ) : plan.type === 'block' ? (
                    <Shield size={14} />
                  ) : (
                    <Sparkles size={14} />
                  )}{' '}
                  {plan.name}
                  {plan.type === 'attack' && (
                    <b>
                      {plan.damage}
                      {plan.hits > 1 ? `×${plan.hits}` : ''}
                    </b>
                  )}
                  {plan.pierce && <b>穿透</b>}
                  {plan.shield > 0 && <b>{plan.shield}</b>}
                  {plan.heal && <b>＋{plan.heal}</b>}
                </span>
                <Sprite
                  id={enemy.id}
                  size={battle.enemies.length > 2 ? 120 : battle.enemies.length > 1 ? 175 : 200}
                />
                <span className="enemy-name">
                  {ENEMIES[enemy.id].name}
                  <AttributeLabel id={enemy.id} />
                </span>
                <Health hp={enemy.hp} max={enemy.maxHp} block={enemy.block} />
                <span className="status-tags">
                  {enemy.hp > 0 && enemy.strength > 0 && <span>力量 {enemy.strength}</span>}
                  {enemy.hp > 0 && ENEMIES[enemy.id].guard && <span>护卫</span>}
                  {enemy.hp > 0 && enemy.id === 'beelzebumon' && (
                    <span>噬能 {enemy.devour ?? 0}/2</span>
                  )}
                  {enemy.hp > 0 && enemyEnrage(run, enemy) > 0 && (
                    <span>
                      狂暴 ＋{enemyEnrage(run, enemy)}/
                      {enemy.id === 'beelzebumon' ? '次行动' : '段'}
                    </span>
                  )}
                  {enemy.hp > 0 && countdown && <span>{countdown}</span>}
                  {enemy.burn > 0 && (
                    <span>
                      <Flame size={12} />
                      {enemy.burn}
                    </span>
                  )}
                  {enemy.mark > 0 && (
                    <span>
                      <Sparkles size={12} />
                      {enemy.mark}
                    </span>
                  )}
                  {enemy.weakened > 0 && <span>虚弱 {enemy.weakened}</span>}
                  {(enemy.vulnerable ?? 0) > 0 && <span>易伤 {enemy.vulnerable}</span>}
                  {enemy.rogue && <span>失控</span>}
                  {enemy.hp <= 0 && <span>已击败</span>}
                </span>
              </button>
            );
          })}
        </div>
        <div className="player-field">
          <div
            className={`player-unit ${motion?.actor === 'player' && motion.phase === 'windup' ? 'acting' : ''} ${motion?.actor === 'enemy' && motion.phase === 'impact' && motion.playerHit ? 'taking-hit' : ''}`}
          >
            <Sprite id={run.form} size={210} />
            <div className="player-caption">
              <strong>
                {FORM_NAMES[run.form]}
                <AttributeLabel id={run.form} />
              </strong>
              <span>
                {run.branch
                  ? BRANCHES[run.branch].tag
                  : run.training === 'defense' && run.stage > 0
                    ? '守护训练'
                    : '与你并肩'}
              </span>
              <Health hp={run.hp} max={run.maxHp} block={battle.block} />
            </div>
          </div>
          <div className="sync-device">
            <div className="sync-dial">
              <ScanLine size={23} />
              <b>
                {battle.sync}
                <small>/6</small>
              </b>
            </div>
            <span>同步率</span>
            <button
              disabled={
                battleLocked ||
                !(run.branch || EVOLUTIONS[run.form]?.endpoint) ||
                battle.sync < 6 ||
                battle.burstUsed
              }
              onClick={onBurst}
            >
              {battle.burst > 0
                ? `爆发 · ${battle.burst} 回合`
                : battle.burstUsed
                  ? '本场已爆发'
                  : run.branch || EVOLUTIONS[run.form]?.endpoint
                    ? '同步爆发'
                    : '究极体解锁'}
            </button>
          </div>
        </div>
        {battle.burst > 0 && <div className="burst-banner">同步爆发 · 攻击每段＋2</div>}
        <div
          className="battle-log"
          key={`${battle.turn}-${battle.played}-${battle.log[0]}`}
          aria-live="polite"
        >
          {battle.log[0]}
        </div>
      </div>
      {activeEnemy && (
        <p className="enemy-mechanic">
          <strong>
            {ENEMIES[activeEnemy.id].name}
            <AttributeLabel id={activeEnemy.id} /> · {plans.get(activeEnemy.uid)!.name}
          </strong>
          <span>{plans.get(activeEnemy.uid)!.detail}</span>
        </p>
      )}
    </>
  );
}
