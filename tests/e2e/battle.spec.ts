import { expect, test, type Page } from '@playwright/test';
import type { Save } from '../../src/game/types';

const SAVE_KEY = 'digimon-journey-v1';
type BattleScenario = 'targets' | 'guard' | 'copy' | 'lock';

async function readSave(page: Page): Promise<Save> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as Save, SAVE_KEY);
}

async function prepareBattle(page: Page, scenario: BattleScenario) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.getByRole('button', { name: /与基尔兽出发/ }).click();
  await page.getByRole('button', { name: /守护之心/ }).click();
  await page.locator('.route-node.available').first().click();
  await expect(page.locator('.battle-view')).toBeVisible();
  await page.evaluate(
    ({ key, mode }) => {
      const save = JSON.parse(localStorage.getItem(key)!) as Save;
      const run = save.run!;
      const battle = run.battle!;
      const first = battle.enemies[0];
      Object.assign(first, {
        uid: 'enemy-a',
        hp: 100,
        maxHp: 100,
        block: 0,
        burn: 0,
        mark: 0,
        strength: 0,
        weakened: 0,
        stagger: 0,
        opening: false,
      });
      battle.energy = 3;
      battle.hand = [{ uid: 'card-strike', id: 'strike', upgraded: false }];
      battle.draw = [];
      battle.discard = [];
      battle.exhaust = [];
      save.settings.reducedMotion = false;

      if (mode === 'targets' || mode === 'guard') {
        const second = {
          ...first,
          uid: 'enemy-b',
          id: mode === 'guard' ? 'knightmon' : first.id,
          hp: 80,
          maxHp: 80,
        };
        battle.enemies = [first, second];
        if (mode === 'targets')
          battle.enemies.push({ ...second, uid: 'enemy-c', hp: 0, deathDone: true });
      }
      if (mode === 'copy') {
        battle.hand = [
          { uid: 'card-copy', id: 'illusion', upgraded: true },
          { uid: 'card-original', id: 'strike', upgraded: false },
        ];
        battle.draw = [{ uid: 'card-draw', id: 'guard', upgraded: false }];
      }
      if (mode === 'lock') {
        Object.assign(run, { branch: 'duke', form: 'dukemon', stage: 3, hp: run.maxHp - 1 });
        Object.assign(battle, { sync: 6, burstUsed: false, supportUsed: false });
        battle.hand.push({ uid: 'card-guard', id: 'guard', upgraded: false });
      }
      localStorage.setItem(key, JSON.stringify(save));
    },
    { key: SAVE_KEY, mode: scenario },
  );
  await page.reload();
  await expect(page.locator('.battle-view')).toBeVisible();
}

test('battle targets default to a living enemy and attacks hit the selected target', async ({
  page,
}) => {
  await prepareBattle(page, 'targets');
  const enemies = page.locator('.enemies .enemy');
  await expect(enemies).toHaveCount(3);
  await expect(enemies.nth(0)).toHaveClass(/targeted/);
  await expect(enemies.nth(2)).toBeDisabled();
  await expect(enemies.nth(2)).toHaveClass(/defeated/);

  await enemies.nth(1).click();
  await expect(enemies.nth(1)).toHaveClass(/targeted/);
  await expect(enemies.nth(0)).not.toHaveClass(/targeted/);
  await page.getByRole('button', { name: '攻击指令，1费', exact: true }).click();
  await page.locator('.use-card').click();
  await expect(page.locator('.end-turn')).toBeEnabled();

  const save = await readSave(page);
  expect(save.run!.battle!.enemies.map((enemy) => enemy.hp)).toEqual([100, 73, 0]);
});

test('attack feedback and settlement preserve guard redirection', async ({ page }) => {
  await prepareBattle(page, 'guard');
  const enemies = page.locator('.enemies .enemy');
  await expect(enemies.nth(0)).toHaveClass(/targeted/);
  await expect(enemies.nth(1)).toContainText('护卫');
  await page.getByRole('button', { name: '攻击指令，1费', exact: true }).click();
  await page.locator('.use-card').click();
  await expect(page.locator('.end-turn')).toBeEnabled();

  const save = await readSave(page);
  expect(save.run!.battle!.enemies.map((enemy) => enemy.hp)).toEqual([100, 73]);
});

test('copy-card cancellation is free and confirmation queues the chosen card once', async ({
  page,
}) => {
  await prepareBattle(page, 'copy');
  const copy = page.getByRole('button', { name: '狐变虚强化，1费', exact: true });
  await copy.click();
  await page.locator('.use-card').click();
  const dialog = page.getByRole('dialog', { name: '选择复制目标' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect((await readSave(page)).run!.battle!.hand).toHaveLength(2);

  await page.locator('.use-card').click();
  await dialog.getByRole('button', { name: '攻击指令，1费', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.end-turn')).toBeEnabled();
  const battle = (await readSave(page)).run!.battle!;
  expect(battle.copyUses).toBe(1);
  expect(battle.hand.filter((card) => card.copied)).toEqual([
    expect.objectContaining({ id: 'strike', copied: true, temporary: true }),
  ]);
  expect([...battle.discard, ...battle.exhaust].map((card) => card.uid)).toContain('card-copy');
});

test('animation locks every battle action and saves only after feedback finishes', async ({
  page,
}) => {
  await prepareBattle(page, 'lock');
  await expect(page.locator('.sync-device button')).toBeEnabled();
  await expect(page.locator('.potion-btn')).toBeEnabled();
  await page.getByRole('button', { name: '攻击指令，1费', exact: true }).click();
  const before = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
  await page.locator('.use-card').click();

  await expect(page.locator('.end-turn')).toBeDisabled();
  await expect(page.locator('.support-btn')).toBeDisabled();
  await expect(page.locator('.potion-btn')).toBeDisabled();
  await expect(page.locator('.sync-device button')).toBeDisabled();
  await expect(page.locator('.hand .game-card').first()).toBeDisabled();
  await expect(page.locator('.enemies .enemy')).toBeDisabled();
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBe(before);

  await expect(page.locator('.end-turn')).toBeEnabled();
  await expect(page.locator('.sync-device button')).toBeEnabled();
  const battle = (await readSave(page)).run!.battle!;
  expect(battle.hand.map((card) => card.uid)).toEqual(['card-guard']);
  expect(battle.enemies[0].hp).toBe(92);
});

test('support cut-in, duplicate queues and unmount cleanup settle at most once', async ({
  page,
}) => {
  await page.goto('/tests/manual/support.html');
  const applied = page.getByTestId('applied');
  const state = page.getByTestId('battle-state');

  await page.getByRole('button', { name: '并发支援验收' }).click();
  const cutIn = page.getByRole('dialog', { name: /登场/ });
  await expect(cutIn).toBeVisible();
  await expect(state).toContainText('"busy":true');
  await cutIn.click();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(applied).toHaveText('1');
  await expect(state).toContainText('"used":true');
  await expect(state).toContainText('"busy":false');

  await page.getByRole('button', { name: '重置战斗' }).click();
  await page.getByRole('button', { name: '重复支援验收' }).click();
  await expect(page.getByRole('dialog', { name: /登场/ })).toBeVisible();
  await expect(applied).toHaveText('2', { timeout: 5000 });
  await expect(state).toContainText('"used":true');

  await page.getByRole('button', { name: '重置战斗' }).click();
  await page.locator('.hand .game-card').first().click();
  await page.locator('.use-card').click();
  await expect(state).toContainText('"busy":true');
  await page.getByRole('button', { name: '重置战斗' }).click();
  await expect(state).toContainText('"busy":false');
  await page.waitForTimeout(800);
  await expect(applied).toHaveText('2');
  await expect(state).toContainText('"enemyHp":50');
  await expect(state).toContainText('"used":false');
});
