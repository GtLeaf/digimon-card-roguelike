import { describe, expect, it } from 'vitest';
import { beginBattle } from '../src/game/battle';
import { makeRun } from '../src/game/engine';
import { enemyPhase, expandedIntent } from '../src/game/enemyRules';
import type { MapNode, Run } from '../src/game/types';

const EXPANDED_ENEMIES = [
  'gotsumon',
  'betamon',
  'monodramon',
  'clockmon',
  'seadramon',
  'gekomon',
  'devimon',
  'skullgreymon',
  'machinedramon',
  'knightmon',
  'phantomon',
  'kuramon',
  'diaboromon',
  'knightchessmonblack',
  'knightchessmonwhite',
  'rookchessmon',
  'bishopchessmon',
  'chrysalimon',
  'infermon',
  'armageddemon',
  'lilithmon',
  'leviamon',
  'grandracmon',
  'daemon',
  'belphemon',
  'barbamon',
  'vajramon',
  'core',
];

function scenario(ids: string[], turn = 1, chapter = 0): Run {
  const run = makeRun('guilmon', 42, false);
  run.row = chapter * run.chapterRows;
  const node: MapNode = {
    id: 'enemy-rule-test',
    row: run.row,
    lane: 0,
    kind: 'battle',
    label: '审核',
    enemies: ids,
    next: [],
  };
  run.currentNode = node;
  beginBattle(run, node);
  run.battle!.turn = turn;
  return run;
}

function intentFor(id: string, turn: number, chapter = 0) {
  const run = scenario([id], turn, chapter);
  return expandedIntent(run, run.battle!.enemies[0]);
}

describe('expanded enemy intent characterization', () => {
  it.each(EXPANDED_ENEMIES)('%s keeps its complete turn and chapter matrix', (id) => {
    const matrix = [0, 4].flatMap((chapter) =>
      [1, 2, 3, 4].map((turn) => ({ chapter, turn, intent: intentFor(id, turn, chapter) })),
    );
    expect(matrix).toMatchSnapshot();
  });

  it('keeps interrupt, armor, rage and counter state behavior', () => {
    const skull = scenario(['skullgreymon'], 3);
    skull.battle!.enemies[0].stagger = 18;
    const stoppedByDamage = expandedIntent(skull, skull.battle!.enemies[0]);
    skull.battle!.enemies[0].stagger = 0;
    skull.battle!.enemies[0].effectiveAttacks = 3;
    const stoppedByCards = expandedIntent(skull, skull.battle!.enemies[0]);

    const machine = scenario(['machinedramon'], 2);
    machine.battle!.enemies[0].armorBroken = true;
    const brokenCharge = expandedIntent(machine, machine.battle!.enemies[0]);
    machine.battle!.turn = 3;
    const brokenCannon = expandedIntent(machine, machine.battle!.enemies[0]);

    const phantom = scenario(['phantomon'], 2);
    phantom.battle!.enemies[0].hp = phantom.battle!.enemies[0].maxHp / 2;
    const rage = expandedIntent(phantom, phantom.battle!.enemies[0]);

    const counters = [0, 1, 3, 5].map((effectiveAttacks) => {
      const run = scenario(['vajramon'], 2);
      run.battle!.enemies[0].effectiveAttacks = effectiveAttacks;
      return expandedIntent(run, run.battle!.enemies[0]);
    });

    expect({
      stoppedByDamage,
      stoppedByCards,
      brokenCharge,
      brokenCannon,
      rage,
      counters,
    }).toMatchSnapshot();
  });

  it('keeps summon limits, crowded boards and core pulse scaling', () => {
    const results = ['machinedramon', 'diaboromon', 'core'].flatMap((id) => {
      const turn = id === 'core' ? 3 : 1;
      const capped = scenario([id], turn);
      capped.battle!.enemies[0].summons = 2;
      const crowded = scenario([id, 'gotsumon', 'betamon'], turn);
      return [
        { id, state: 'summon-cap', intent: expandedIntent(capped, capped.battle!.enemies[0]) },
        { id, state: 'crowded', intent: expandedIntent(crowded, crowded.battle!.enemies[0]) },
      ];
    });
    const pulse = scenario(['core', 'gotsumon', 'betamon'], 4);
    results.push({
      id: 'core',
      state: 'crowded',
      intent: expandedIntent(pulse, pulse.battle!.enemies[0]),
    });
    expect(results).toMatchSnapshot();
  });

  it('keeps phase offsets and custom cycle lengths', () => {
    const run = scenario(['core'], 4);
    const enemy = run.battle!.enemies[0];
    expect([enemyPhase(4, enemy), enemyPhase(4, enemy, 4)]).toEqual([0, 3]);
    enemy.phaseOffset = 2;
    expect(enemyPhase(4, enemy)).toBe(2);
    expect(enemyPhase(4, enemy, 4)).toBe(1);
  });
});
