import { discardDraft } from './ui-driver.mjs';
import { applyAndContinue } from './ui-driver.mjs';
import { projectAction, locale, openRow } from './ui-driver.mjs';

// The docked Format inspector hides the Detail tools, so switch views from the toolbar.
async function toolbarView(page, value) {
  await page.locator('[data-map-view="' + value + '"]').click();
  if (await page.locator('#mind-convert-root').isVisible())
    await page.locator('[data-choice=apply]').click();
  await expect(page.locator('[data-map-view="' + value + '"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
}
import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

test('transparent background/border preview, themes, views, undo and portable export', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?examples=all');
  await expect(page).toHaveTitle(/Card Atlas/);
  await page.locator('[data-action=example]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
  await openRow(page, page.locator('.card-row[data-card-id=card-user-service]'));
  await locale(page, 'en');
  await page.locator('#panel-tabs button').nth(2).click();
  const bg = page.locator('[name=appearance-backgroundTransparent]');
  const border = page.locator('[name=appearance-borderTransparent]');
  await expect(bg).not.toBeChecked();
  await bg.check();
  await border.check();
  const preview = page.locator('#format-card-preview .graph-card');
  await expect(preview).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(preview).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
  await expect(preview).toHaveCSS('box-shadow', 'none');
  await expect(page.getByText('Transparent background', { exact: true })).toBeVisible();
  await expect(bg).toBeChecked();
  await page.locator('#theme-toggle').click();
  await expect(preview).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await applyAndContinue(page, page.locator('.editor [type=submit]'));
  const card = page.locator('.graph-card[data-id=card-user-service]');
  await expect(card).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(card).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
  await page.locator('[data-action=undo]').first().click();
  await expect(card).not.toHaveClass(/transparent-background/);
  await page.locator('[data-action=redo]').first().click();
  await expect(card).toHaveClass(/transparent-background/);
  // Mind conversion is its own explicit step, so Undo/Redo is checked before switching views.
  await toolbarView(page, 'mind');
  await expect(card).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
  await page.screenshot({ path: 'planning/design/transparent-dark-mind.png' });
  const downloadPromise = page.waitForEvent('download');
  await projectAction(page, 'export');
  const downloaded = await downloadPromise;
  const text = await fs.readFile(await downloaded.path(), 'utf8');
  const data = JSON.parse(text).cards.find((c) => c.id === 'card-user-service');
  expect(data.extensions['card-atlas:appearance']).toMatchObject({
    backgroundTransparent: true,
    borderTransparent: true,
  });
  expect(data.style.backgroundColor).toMatch(/^#[0-9a-f]{6}$/i);
  const imported = await page.evaluate(async (text) => {
    const { stage } = await import('/assets/js/json/validator.js');
    const { store } = await import('/assets/js/app.js');
    const result = stage(text);
    if (!result.errors.length) store.replace(result.project);
    return result.errors;
  }, text);
  expect(imported).toEqual([]);
  await openRow(page, page.locator('.card-row[data-card-id=card-user-service]'));
  await expect(bg).toBeChecked();
  await bg.uncheck();
  await border.uncheck();
  await applyAndContinue(page, page.locator('.editor [type=submit]'));
  await expect(card).not.toHaveClass(/transparent-background/);
  await page.locator('#theme-toggle').click();
  await toolbarView(page, 'card');
  await expect(card).toHaveCSS('background-color', 'rgb(227, 239, 232)');
  await page.screenshot({ path: 'planning/design/transparent-restored-light.png' });
  expect(errors).toEqual([]);
});

test('Cancel and reset transparent draft keep applied colors', async ({ page }) => {
  await page.goto('/?examples=all');
  await page.locator('[data-action=example]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
  await openRow(page, page.locator('.card-row[data-card-id=card-user-api]'));
  await page.locator('#panel-tabs button').nth(2).click();
  const bg = page.locator('[name=appearance-backgroundTransparent]');
  await bg.check();
  await discardDraft(page);
  await expect(bg).not.toBeChecked();
  await bg.check();
  await page.locator('#reset-appearance').click();
  await expect(bg).not.toBeChecked();
  await expect(page.locator('.graph-card[data-id=card-user-api]')).not.toHaveClass(
    /transparent-background/,
  );
});
