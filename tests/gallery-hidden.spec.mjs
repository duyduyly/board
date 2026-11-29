import { test, expect } from '@playwright/test';

const VISIBLE_IDS = [
  'howto',
  'learn-topic',
  'learn-topic-blank',
  'project-plan',
  'project-plan-blank',
  'notes-journal',
  'notes-journal-blank',
  'system-architecture',
  'system-architecture-blank',
  'group-atlas',
  'timeline-atlas',
];
const CATEGORIES = ['personal', 'learning', 'work', 'project', 'mind'];
const tileIds = (page) =>
  page.locator('.template-tile').evaluateAll((tiles) => tiles.map((tile) => tile.dataset.template));
const tileLabels = (page) => page.locator('.template-tile span').allTextContents();

test('the gallery shows only the current examples in catalog order', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.template-tile')).toHaveCount(VISIBLE_IDS.length);
  expect(await tileIds(page)).toEqual(VISIBLE_IDS);
  await expect(page.locator('[data-template=personal]')).toHaveCount(0);
});

test('?examples=all also lists the retired examples', async ({ page }) => {
  await page.goto('/?examples=all');
  await expect(page.locator('.template-tile')).toHaveCount(22);
  await expect(page.locator('[data-template=personal]')).toHaveCount(1);
});

test('tile labels follow the locale', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.template-tile')).toHaveCount(VISIBLE_IDS.length);
  const vi = await tileLabels(page);
  await page.locator('#locale').selectOption('en');
  await expect(page.locator('#template-gallery h1')).toHaveText('Templates');
  const en = await tileLabels(page);
  expect(en).toHaveLength(vi.length);
  expect(en).not.toEqual(vi);
  expect(en[0]).toContain('How to use Card Atlas');
});

test('a tile is reachable by Tab and opens with Enter', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.template-tile')).toHaveCount(VISIBLE_IDS.length);
  await page.locator('#template-search').focus();
  const first = page.locator('.template-tile').first();
  for (let i = 0; i < 12 && !(await first.evaluate((el) => el === document.activeElement)); i++)
    await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#map-view')).toHaveAttribute('data-active-view', 'mind');
  await expect(page.locator('.graph-card').first()).toBeVisible();
});

test('every category filter has visible examples and a search miss shows the empty state', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.template-tile')).toHaveCount(VISIBLE_IDS.length);
  for (const category of CATEGORIES) {
    await page.locator('[data-category=' + category + ']').click();
    expect(await page.locator('.template-tile').count(), category).toBeGreaterThan(0);
  }
  await page.locator('[data-category=all]').click();
  await page.locator('#template-search').fill('zzz-no-such-example');
  await expect(page.locator('.template-tile')).toHaveCount(0);
  await expect(page.locator('.template-grid')).toContainText('Chưa có mẫu trong nhóm này.');
});

for (const width of [1440, 1024]) {
  test('the gallery has no horizontal overflow at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('.template-tile')).toHaveCount(VISIBLE_IDS.length);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
}
