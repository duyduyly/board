import { test, expect } from '@playwright/test';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1000, height: 800 },
];

for (const size of SIZES) {
  test(`Fit keeps notes clear of the selection toolbar at ${size.width}x${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await page.locator('[data-template="system-architecture"]').click();
    const cards = page.locator('.graph-card');
    await expect(cards.first()).toBeVisible();
    await cards.nth(0).click();
    for (const i of [1, 2, 3]) await cards.nth(i).click({ modifiers: ['Shift'] });
    const tools = page.locator('#selection-tools');
    await expect(tools).toBeVisible();
    await page.locator('[data-action="fit"]').click();
    await page.waitForTimeout(200);
    const toolsBox = await tools.boundingBox();
    const rects = await cards.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      }),
    );
    for (const r of rects) {
      if (!r.width || !r.height) continue;
      const overlap =
        r.x < toolsBox.x + toolsBox.width &&
        r.x + r.width > toolsBox.x &&
        r.y < toolsBox.y + toolsBox.height &&
        r.y + r.height > toolsBox.y;
      expect(overlap).toBe(false);
    }
  });
}
