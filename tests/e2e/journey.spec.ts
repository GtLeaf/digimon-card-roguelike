import { expect, test, type Page } from '@playwright/test';

function monitorErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

test('home panels and settings remain keyboard closable on a phone viewport', async ({ page }) => {
  const errors = monitorErrors(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /新的旅途/ })).toBeVisible();

  await page.locator('.topbar').getByRole('button', { name: '设置', exact: true }).click();
  const settings = page.getByRole('dialog', { name: '旅途设置' });
  await expect(settings).toBeVisible();
  const motion = settings.getByRole('button', { name: /减少动态效果/ });
  await motion.click();
  await expect(motion).toContainText('已开启');
  await expect(page.locator('body')).toHaveClass(/reduce-motion/);
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);

  await page.locator('.topbar').getByRole('button', { name: '数码图鉴', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '数码图鉴' })).toBeVisible();
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('codex and collection preserve evolution-tree navigation and form targeting', async ({
  page,
}) => {
  const errors = monitorErrors(page);
  await page.goto('/');

  await page
    .locator('.topbar')
    .getByRole('button', { name: /^伙伴图鉴/ })
    .click();
  const collection = page.getByRole('dialog', { name: '扫描与伙伴图鉴' });
  await expect(collection).toBeVisible();
  await collection.getByText(/^搭档形态 ·/).click();
  await collection.getByRole('button', { name: '查看进化路线' }).click();
  await expect(page.getByRole('dialog', { name: '进化路线与条件' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.keyboard.press('Escape');

  await page.locator('.topbar').getByRole('button', { name: '数码图鉴', exact: true }).click();
  const codex = page.getByRole('dialog', { name: '数码图鉴' });
  await codex.getByRole('button', { name: /^卡片/ }).click();
  await codex.getByRole('button', { name: '火球，1费', exact: true }).click();
  const detail = page.getByRole('dialog', { name: '火球', exact: true });
  await expect(detail).toBeVisible();
  await detail.getByRole('button', { name: '在进化路线中查看' }).click();

  const tree = page.getByRole('dialog', { name: '进化路线与条件' });
  await expect(tree).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(tree.locator('.evo-node.selected strong')).toHaveText('基尔兽');
  await expect(tree.getByRole('heading', { name: /基尔兽/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('starting a journey reaches battle and preserves deck, card and save interactions', async ({
  page,
}) => {
  const errors = monitorErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: /与基尔兽出发/ }).click();
  await expect(page.getByRole('heading', { name: '带上一份祝福。' })).toBeVisible();
  await page.getByRole('button', { name: /守护之心/ }).click();

  const firstNode = page.locator('.route-node.available').first();
  await expect(firstNode).toBeVisible();
  await firstNode.click();
  await expect(page.locator('.battle-view')).toBeVisible();
  await expect(page.locator('.hand .game-card').first()).toBeVisible();

  await page.getByRole('button', { name: '查看牌组', exact: true }).click();
  const deck = page.getByRole('dialog', { name: /卡组与牌堆/ });
  await expect(deck).toBeVisible();
  await deck.getByRole('tab', { name: /弃牌堆/ }).click();
  await expect(deck.getByRole('tab', { name: /弃牌堆/ })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(deck).toHaveCount(0);

  const card = page.locator('.hand .game-card').first();
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  const useCard = page.locator('.use-card');
  await expect(useCard).toBeEnabled();
  await useCard.click();
  await expect(card).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: '结束回合' })).toBeVisible();

  const saved = await page.evaluate(() => {
    const raw = localStorage.getItem('digimon-journey-v1');
    return raw ? JSON.parse(raw) : null;
  });
  expect(saved?.version).toBe(3);
  expect(saved?.run?.screen).toBe('battle');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
