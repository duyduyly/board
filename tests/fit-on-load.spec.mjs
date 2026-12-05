import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { view as switchMapView } from './ui-driver.mjs';

const FIXTURE = new URL('./fixtures/fit-on-load.json', import.meta.url);
const FORMAT_TAB = 2;
const card = (page, id) => page.locator(`.graph-card[data-id="${id}"]`);

async function load(page) {
  await page.goto('/?examples=all');
  await page.locator('#file-input').setInputFiles({
    name: 'fit-on-load.json',
    mimeType: 'application/json',
    buffer: await fs.readFile(FIXTURE),
  });
  await page.locator('#modal [data-choice=apply]').click();
  await expect(card(page, 'big')).toBeVisible();
}
// Mind nodes keep an absolutely placed hierarchy marker below the box, so scrollHeight overstates the
// spill there; measure how far the last text block runs past the box's own padding instead.
const textOverflow = (page, id) =>
  card(page, id).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const padding = parseFloat(window.getComputedStyle(el).paddingBottom);
    const text = [...el.querySelectorAll('h3,.card-summary')].filter((n) => n.offsetParent);
    return Math.max(...text.map((n) => n.getBoundingClientRect().bottom)) - (box.bottom - padding);
  });
// Content height beyond the box means the title spills out of the card.
const spill = (page, id) => card(page, id).evaluate((el) => el.scrollHeight - el.clientHeight);

test('opening a project re-measures stale Fit notes and leaves fixed notes alone', async ({
  page,
}) => {
  await load(page);
  expect(await spill(page, 'big')).toBeLessThanOrEqual(2);
  expect(await spill(page, 'fixed')).toBeGreaterThan(20);
  const fixedBox = await card(page, 'fixed').boundingBox();
  expect(Math.round(fixedBox.height)).toBeLessThan(130);
});

test('the corrected size is an import adjustment, not an Undo step', async ({ page }) => {
  await load(page);
  await expect(page.locator('[data-action=undo]')).toBeDisabled();
  await expect(page.locator('#save-state')).toHaveClass(/dirty/);
});

test('opening a project also re-measures stale Fit notes in the Mind Map view', async ({
  page,
}) => {
  await load(page);
  await switchMapView(page, 'mind');
  await expect(page.locator('#mind-view-banner')).toBeVisible();
  await expect(card(page, 'mfit')).toBeVisible();
  expect(await textOverflow(page, 'mfit')).toBeLessThanOrEqual(2);
  expect(await spill(page, 'mmanual')).toBeGreaterThan(20);
  await expect(page.locator('[data-action=undo]')).toBeDisabled();
});

test('Fit applied from Format in the Mind Map keeps the text inside the node', async ({ page }) => {
  await load(page);
  await switchMapView(page, 'mind');
  await card(page, 'mmanual').focus();
  await page.keyboard.press('Enter');
  await page.locator('#panel-tabs button').nth(FORMAT_TAB).click();
  await page.locator('[name=appearance-sizeMode]').selectOption('fit');
  await page.locator('#panel-body form button[type=submit]').click();
  await expect(page.locator('#detail-panel')).not.toBeVisible();
  expect(await textOverflow(page, 'mmanual')).toBeLessThanOrEqual(2);
});
