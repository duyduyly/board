import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { openSearch, view } from './ui-driver.mjs';

// Title icon (E083) outside the card face: Timeline note titles, the card list, node transfer,
// selection JSON export, copy/paste and the narrow layout. Only visible controls are driven;
// the store is read through a dynamic import and never written.
const FIXTURE = new URL('./fixtures/title-icon-project.json', import.meta.url);
const NS = 'card-atlas:title-icon';
const ALPHA = 'ti-a',
  BETA = 'ti-b',
  GAMMA = 'ti-c';

async function openProject(page) {
  const project = JSON.parse(await fs.readFile(FIXTURE, 'utf8'));
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'title-icon-project.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page
    .locator('[data-choice=apply]')
    .click({ timeout: 2000 })
    .catch(() => {});
  await expect(page.locator('[data-map-view]').first()).toBeVisible();
  return project;
}

const cardOf = (page, id) =>
  page.evaluate(
    async (cardId) =>
      structuredClone(
        (await import('/assets/js/app.js')).store.project.cards.find((c) => c.id === cardId),
      ),
    id,
  );
const iconOf = async (page, id) => (await cardOf(page, id)).extensions?.[NS]?.src ?? null;

async function boardView(page) {
  await view(page, 'card');
  await page.locator('[data-action=fit]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
}

// The ::before box is one em wide and one em tall, so its width follows the font size.
async function expectIconBox(locator) {
  const box = await locator.evaluate((el) => {
    const pseudo = window.getComputedStyle(el, '::before');
    return {
      width: parseFloat(pseudo.width),
      font: parseFloat(window.getComputedStyle(el).fontSize),
      image: pseudo.backgroundImage,
    };
  });
  expect(box.width).toBeGreaterThan(0);
  expect(Math.abs(box.width - box.font)).toBeLessThanOrEqual(1);
  expect(box.image).toContain('data:image/png');
}

async function exportNode(page, id) {
  await openSearch(page);
  await page.locator(`.card-row[data-card-id=${id}]`).click();
  if (!(await page.locator('.node-transfer-tools').evaluate((e) => e.open)))
    await page.locator('.node-transfer-tools summary').click();
  await page.locator('#export-node').click();
  if (await page.locator('#transfer-acknowledge').count())
    await page.locator('#transfer-acknowledge').check();
  const pending = page.waitForEvent('download');
  await page.locator('[data-choice=accept]').click();
  return JSON.parse(await fs.readFile(await (await pending).path(), 'utf8'));
}

async function updateNode(page, id, file, takeFormat) {
  await openSearch(page);
  await page.locator(`.card-row[data-card-id=${id}]`).click();
  if (!(await page.locator('.node-transfer-tools').evaluate((e) => e.open)))
    await page.locator('.node-transfer-tools summary').click();
  await page.locator('#import-node-file').setInputFiles({
    name: 'node.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await expect(page.locator('#modal')).toBeVisible();
  if (takeFormat) await page.locator('#transfer-format').check();
  await page.locator('[data-choice=accept]').click();
  await page.locator('#panel-body [type=submit]').click();
  await expect(page.locator('#detail-panel')).not.toBeVisible();
}

test('Timeline note titles and card list names show the icon at the font size', async ({
  page,
}) => {
  await openProject(page);
  await page.locator('[data-map-view=timeline]').click();
  await expect(page.locator('section#timeline-view')).toBeVisible();
  const entries = page.locator('#timeline-view li.timeline-entry');
  const alpha = entries.locator('h3[data-title-icon]');
  await expect(alpha.first()).toBeVisible();
  await expect(alpha).toHaveCount(2);
  await expectIconBox(alpha.first());
  await expect(
    page.locator('#timeline-view li.timeline-entry h3:not([data-title-icon])'),
  ).toHaveCount(2);
  await openSearch(page);
  const named = page.locator('.card-row .name[data-title-icon]');
  await expect(named).toHaveCount(2);
  await expectIconBox(named.first());
  await expect(page.locator(`.card-row[data-card-id=${GAMMA}] .name`)).not.toHaveAttribute(
    'data-title-icon',
    /.*/,
  );
});

test('Node file keeps the icon on Update only when the format is taken', async ({ page }) => {
  await openProject(page);
  const alphaIcon = await iconOf(page, ALPHA);
  const betaIcon = await iconOf(page, BETA);
  expect(alphaIcon).toBeTruthy();
  expect(betaIcon).not.toBe(alphaIcon);

  const file = await exportNode(page, ALPHA);
  expect(file.cards[0].extensions[NS].src).toBe(alphaIcon);
  await page.locator('[data-action=close]').click();

  // Without "take format" neither an existing nor a missing icon changes.
  await updateNode(page, BETA, file, false);
  expect(await iconOf(page, BETA)).toBe(betaIcon);
  await updateNode(page, GAMMA, file, false);
  expect(await iconOf(page, GAMMA)).toBeNull();

  // With "take format" the incoming icon replaces or fills in.
  await updateNode(page, BETA, file, true);
  expect(await iconOf(page, BETA)).toBe(alphaIcon);
  await updateNode(page, GAMMA, file, true);
  expect(await iconOf(page, GAMMA)).toBe(alphaIcon);
});

test('Selection JSON export and copy/paste keep the icon', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__selectionClipboard = text;
        },
      },
    });
  });
  await openProject(page);
  const alphaIcon = await iconOf(page, ALPHA);
  await boardView(page);
  const a = await page.locator(`.graph-card[data-id=${ALPHA}]`).boundingBox();
  const b = await page.locator(`.graph-card[data-id=${BETA}]`).boundingBox();
  await page.keyboard.down('Shift');
  await page.mouse.move(b.x + b.width + 10, b.y + b.height + 10);
  await page.mouse.down();
  await page.mouse.move(a.x - 10, a.y - 10, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.locator('.graph-card.selected')).toHaveCount(2);
  await page.locator('#selection-json > summary').click();
  await page.locator('[data-action=selection-copy-json]').click();
  const payload = JSON.parse(await page.evaluate(() => window.__selectionClipboard));
  const exported = payload.cards.find((c) => c.id === ALPHA);
  expect(exported.extensions[NS].src).toBe(alphaIcon);

  await page.locator('[data-action=clear-selection]').click();
  await page.locator('.graph-card[data-id=' + ALPHA + ']').click();
  await expect(page.locator('.graph-card.selected')).toHaveCount(1);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(page.locator('.graph-card')).toHaveCount(5);
  const copy = await page.evaluate(
    async ([id, ns]) => {
      const { store } = await import('/assets/js/app.js');
      const card = store.project.cards.find((c) => c.id !== id && c.title === 'Alpha icon');
      return card?.extensions?.[ns]?.src ?? null;
    },
    [ALPHA, NS],
  );
  expect(copy).toBe(alphaIcon);
});

test('The icons cause no horizontal overflow at 801px', async ({ page }) => {
  await page.setViewportSize({ width: 801, height: 900 });
  await openProject(page);
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  expect(await overflow()).toBeLessThanOrEqual(0);
  await openSearch(page);
  await expect(page.locator('.card-row .name[data-title-icon]').first()).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
  await boardView(page);
  expect(await overflow()).toBeLessThanOrEqual(0);
});
