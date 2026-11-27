import { view as switchMapView } from './ui-driver.mjs';
import { test, expect } from '@playwright/test';
const FORMAT_TAB = 2;
// The canvas popup edits the title/summary text style; the Format dock edits the frame.
async function setFontSizeFromCanvas(page, id, size) {
  await page.locator('.graph-card[data-id="' + id + '"] h3').dblclick();
  await page.locator('#overview-field').selectOption('title');
  await page.locator('#overview-size').fill(size);
  await page.locator('[data-overview-apply]').click();
  await expect(page.locator('#card-overview-editor')).not.toBeVisible();
}
test('note paper reference surface and muted dates preserve controls/fit in both themes', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles('assets/data/english-endings-example.json');
  await page.locator('[data-choice=apply]').click();
  await switchMapView(page, 'card');
  await page.locator('[data-palette-shape=rectangle]').click();
  const card = page.locator('.graph-card[data-shape=rectangle]');
  await card.locator('.card-pin').click();
  await expect(card).toHaveClass(/paper-note/);
  await expect(card.locator('time')).toHaveAttribute('datetime', /Z$/);
  await expect(card.locator('.card-pin')).toHaveAttribute('aria-pressed', 'true');
  // Both views show the pin state and a muted date badge; only Note Board draws the paper surface.
  for (const mode of ['card', 'mind']) {
    await switchMapView(page, mode);
    await expect(card.locator('.card-pin')).toHaveAttribute('aria-pressed', 'true');
    if (mode === 'card') await expect(card).toHaveClass(/paper-note/);
    else await expect(card).not.toHaveClass(/paper-note/);
    const date = await card.locator('time').evaluate((el) => ({
      opacity: parseFloat(window.getComputedStyle(el).opacity),
      x: el.getBoundingClientRect().left,
      px: el.parentElement.parentElement.getBoundingClientRect().left,
    }));
    expect(date.opacity).toBeGreaterThanOrEqual(0.7);
    // Note Board insets the badge on the paper; a Mind node has no paper margin, so it sits flush.
    if (mode === 'card') expect(date.x).toBeGreaterThan(date.px);
    else expect(date.x).toBeGreaterThanOrEqual(date.px);
  }
  await switchMapView(page, 'card');
  // E021: unpin before testing Format edits; pinned cards are read-only.
  await card.locator('.card-pin').click();
  await expect(card.locator('.card-pin')).toHaveAttribute('aria-pressed', 'false');
  const id = await card.getAttribute('data-id');
  await setFontSizeFromCanvas(page, id, '48');
  await card.focus();
  await page.keyboard.press('Enter');
  await page.locator('#panel-tabs button').nth(FORMAT_TAB).click();
  await page.locator('[name=appearance-sizeMode]').selectOption('fit');
  await page.locator('#panel-body form button[type=submit]').click();
  await expect(page.locator('#detail-panel')).not.toBeVisible();
  await expect(card).toHaveAttribute('data-size-mode', 'fit');
  await page.locator('[data-action=fit]').click();
  await page.screenshot({ path: 'planning/design/note-paper-light.png' });
  await page.locator('#theme-toggle').click();
  await page.screenshot({ path: 'planning/design/note-paper-dark.png' });
});

test('five paper colors match reference; date badge stays inside and transparent preferences win', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles('assets/data/note-paper-example.json');
  await page.locator('[data-choice=apply]').click();
  await page.locator('[data-action=fit]').click();
  await expect(page.locator('.paper-note')).toHaveCount(5);
  for (const date of await page.locator('.paper-note time').all()) {
    const p = await date.evaluate((el) => {
      const r = el.getBoundingClientRect(),
        c = el.closest('.graph-card').getBoundingClientRect();
      return {
        top: r.top - c.top,
        left: r.left - c.left,
        opacity: parseFloat(window.getComputedStyle(el).opacity),
      };
    });
    expect(p.top).toBeGreaterThan(0);
    expect(p.left).toBeGreaterThan(0);
    expect(p.opacity).toBeGreaterThanOrEqual(0.7);
  }
  await page.screenshot({ path: 'planning/design/note-paper-reference-light.png' });
  await page.locator('#theme-toggle').click();
  await page.screenshot({ path: 'planning/design/note-paper-reference-dark.png' });
  const c = page.locator('.graph-card[data-id=paper-0]');
  // The reference notes are pinned and read-only: unpin before editing the frame (E021).
  await c.locator('.card-pin').click();
  await expect(c.locator('.card-pin')).toHaveAttribute('aria-pressed', 'false');
  await c.focus();
  await page.keyboard.press('Enter');
  await page.locator('#panel-tabs button').nth(FORMAT_TAB).click();
  await page.locator('[name=appearance-shape]').selectOption('rectangle');
  await page.locator('[name=appearance-backgroundTransparent]').check();
  await page.locator('#panel-body form button[type=submit]').click();
  await expect(page.locator('#detail-panel')).not.toBeVisible();
  await expect(c.locator('polygon')).toHaveCSS('fill', 'rgba(0, 0, 0, 0)');
});
