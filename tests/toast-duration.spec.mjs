import fs from 'node:fs';
import { test, expect } from '@playwright/test';

const FIXTURE = fs.readFileSync(
  new URL('./fixtures/timeline-boards-project.json', import.meta.url),
  'utf8',
);
const SHORT_TOAST_MS = 5000;
const LONG_TOAST_MAX_MS = 10000;

test('a long Undo explanation outlives the default toast time and still hides by the maximum', async ({
  page,
}) => {
  test.setTimeout(30000);
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'timeline-boards.json',
    mimeType: 'application/json',
    buffer: Buffer.from(FIXTURE),
  });
  await page
    .locator('[data-choice=apply]')
    .click({ timeout: 2000 })
    .catch(() => {});
  await page.locator('[data-palette-kind=timeline-group]').click();
  await expect(page.getByLabel('Tên nhóm')).toBeVisible();
  await page.locator('[data-choice=cancel]').click();
  const toast = page.locator('#toast');
  await expect(toast).toBeVisible();
  const shown = Date.now();
  await page.waitForTimeout(SHORT_TOAST_MS + 500);
  await expect(toast).toBeVisible();
  await expect(toast).toBeHidden({ timeout: LONG_TOAST_MAX_MS });
  expect(Date.now() - shown).toBeLessThanOrEqual(LONG_TOAST_MAX_MS + 1000);
});
