import { EXPANDED_ENEMY_RULES } from './expandedEnemyRules';
import type { Enemy, Intent, Run } from './types';

export const enemyPhase = (turn: number, enemy: Enemy, cycle = 3) =>
  (turn - 1 + (enemy.phaseOffset ?? 0)) % cycle;

export function expandedIntent(run: Run, enemy: Enemy): Intent | undefined {
  const rule = EXPANDED_ENEMY_RULES[enemy.id];
  if (!rule) return undefined;
  const battle = run.battle;
  const turn = battle?.turn ?? 1;
  const alive = battle ? battle.enemies.filter((x) => x.hp > 0).length : 1;
  return rule({
    enemy,
    phase: enemyPhase(turn, enemy),
    chapter: Math.floor(run.row / run.chapterRows),
    alive,
    canSummon: (enemy.summons ?? 0) < 2 && alive < 3,
    phaseAt: (cycle) => enemyPhase(turn, enemy, cycle),
  });
}
