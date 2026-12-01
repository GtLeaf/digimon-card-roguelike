import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { previewAction, reduceGame } from '../src/game/engine';
import type { Action, Card, Save } from '../src/game/types';
import { balanceScenario } from './helpers/balanceScenario';

const card = (id: string, uid = id): Card => ({ id, uid, upgraded: false });

// 战斗内核重构的整局行为基线：逐步固定预览反馈、完整存档、牌堆与 RNG 状态。
// 只有确认玩法需要变化时才允许更新这些指纹，纯重构必须保持完全相同。
function battleTrace(initial: Save) {
  let state = initial;
  const steps: { action: Action; preview: unknown; state: Save }[] = [];
  return {
    state: () => state,
    run(action: Action) {
      const before = structuredClone(state);
      const preview = previewAction(state, action);
      expect(state).toEqual(before);
      state = reduceGame(state, action);
      steps.push({ action, preview, state });
      return state;
    },
    digest: () => createHash('sha256').update(JSON.stringify(steps)).digest('hex'),
  };
}

describe('battle engine characterization', () => {
  it('locks copy, guard, scatter, support and turn transition state including RNG', () => {
    const initial = balanceScenario(
      [card('illusion'), card('leaf'), card('talisman'), card('giantMissile')],
      'renamon',
      ['knightmon', 'clockmon', 'goblimon'],
    );
    const r = initial.run!;
    const b = r.battle!;
    b.energy = 30;
    b.charge = 2;
    r.hp = 50;
    r.maxHp = 100;
    r.support = 'picodevimon';
    for (const enemy of b.enemies) {
      enemy.hp = enemy.maxHp = 200;
      enemy.block = 0;
    }
    const trace = battleTrace(initial);
    trace.run({ type: 'play', uid: 'illusion', target: b.enemies[2].uid, copyUid: 'leaf' });
    const copied = trace.state().run!.battle!.hand.find((card) => card.copied);
    expect(copied).toBeDefined();
    trace.run({ type: 'play', uid: copied!.uid, target: b.enemies[2].uid });
    trace.run({ type: 'play', uid: 'talisman', target: b.enemies[2].uid });
    trace.run({ type: 'play', uid: 'giantMissile', target: b.enemies[2].uid });
    trace.run({ type: 'support', target: b.enemies[2].uid });
    trace.run({ type: 'potion' });
    trace.run({ type: 'beginEnemyTurn' });
    while (true) {
      const current = trace.state().run!.battle!;
      const index = current.enemyTurnIndex;
      if (index === null || index >= current.enemies.length) break;
      trace.run({ type: 'enemyStep' });
    }
    trace.run({ type: 'finishEnemyTurn' });
    expect(trace.state().run).toMatchObject({ screen: 'battle' });
    expect(trace.state().run!.battle).toMatchObject({ turn: 2, enemyTurnIndex: null });
    expect(trace.digest()).toMatchInlineSnapshot(
      `"9926b081afbb2a14dab8295dd692dd2457dbd448c551ed8c35acc3105fc03f52"`,
    );
  });

  it('locks burn, summon, pulse and damage-over-time sequencing', () => {
    const initial = balanceScenario([card('spirit')], 'kyubimon', ['machinedramon', 'core']);
    const r = initial.run!;
    const b = r.battle!;
    r.hp = r.maxHp = 1000;
    b.energy = 10;
    b.block = 4;
    for (const enemy of b.enemies) {
      enemy.hp = enemy.maxHp = 200;
      enemy.block = 0;
    }
    b.enemies[1].phaseOffset = 3;
    const trace = battleTrace(initial);
    trace.run({ type: 'play', uid: 'spirit', target: b.enemies[1].uid });
    trace.run({ type: 'beginEnemyTurn' });
    while (true) {
      const current = trace.state().run!.battle!;
      const index = current.enemyTurnIndex;
      if (index === null || index >= current.enemies.length) break;
      trace.run({ type: 'enemyStep' });
    }
    trace.run({ type: 'finishEnemyTurn' });
    expect(trace.state().run).toMatchObject({ screen: 'battle' });
    expect(trace.state().run!.battle!.enemies).toHaveLength(3);
    expect(trace.state().run!.battle).toMatchObject({ turn: 2, enemyTurnIndex: null });
    expect(trace.digest()).toMatchInlineSnapshot(
      `"8645836f1eecad95f311d7d80a24a023f69391cb6c85ce7d423f857634185c34"`,
    );
  });

  it('locks lethal feedback and elite reward generation', () => {
    const initial = balanceScenario([card('strike')]);
    const r = initial.run!;
    r.currentNode!.kind = 'elite';
    r.battle!.enemies[0].hp = 1;
    r.battle!.enemies[0].block = 0;
    const trace = battleTrace(initial);
    trace.run({ type: 'play', uid: 'strike' });
    expect(trace.state().run).toMatchObject({ screen: 'reward' });
    expect(trace.state().run!.reward?.relic).toBeDefined();
    expect(trace.digest()).toMatchInlineSnapshot(
      `"c36defc9e611524b3e00cd02a026e2c317accc37853a18077d73ec91b90b2a2d"`,
    );
  });
});
