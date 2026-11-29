import { view as switchMapView } from './ui-driver.mjs';
import { applyAndContinue } from './ui-driver.mjs';
import { openSearch } from './ui-driver.mjs';
import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const READER = 'iframe.html-document-frame';
const EDITOR_FRAME = '#block-editor .gjs-frame';
const IMAGE_INPUT =
  '#block-editor input[type=file][accept^="image/"]:not([data-image-replace-file])';
const openArchitecture = async (page) => {
  await page.goto('/?examples=all');
  await page.locator('[data-template=architecture]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
};
const openDetail = async (page, id = 'card-user-service') => {
  await openSearch(page);
  await page.locator('.card-row[data-card-id="' + id + '"]').click();
  await expect(page.locator('#detail-panel')).toHaveAttribute('open', '');
};
// Detail edit tab is the GrapesJS block editor; HTML source mode is the visible way to enter markup.
const openEditTab = async (page) => {
  await page.locator('#panel-tabs button').nth(1).click();
  await expect(page.locator('[data-editor-mode=visual]')).toBeEnabled();
};
const typeDocumentDraft = async (page, html) => {
  await page.locator('[data-editor-mode=html]').click();
  await page.locator('[data-editor-source]').fill(html);
};
const committedDocument = (page, id = 'card-user-service') =>
  page.evaluate(async (cardId) => {
    const { store } = await import('/assets/js/app.js');
    return JSON.stringify(
      store.project.cards.find((c) => c.id === cardId).extensions?.['card-atlas:document'] ?? null,
    );
  }, id);
// A canvas note opens the same text editor as a popup when its title is double-clicked.
const setTitleFromCanvas = async (page, id, value) => {
  await page.locator('.graph-card[data-id="' + id + '"] h3').dblclick();
  await page.locator('#overview-field').selectOption('title');
  await page.locator('#overview-text').fill(value);
  await page.locator('[data-overview-apply]').click();
  await expect(page.locator('#card-overview-editor')).not.toBeVisible();
};
test('gallery categories, responsive and local template assets', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('.template-tile')).toHaveCount(11);
  await page.locator('#locale').selectOption('en');
  await expect(page.locator('#template-gallery h1')).toHaveText('Templates');
  await page.screenshot({ path: 'planning/design/feedback-01-gallery.png' });
  await expect(page.locator('.template-grid')).toHaveCSS(
    'grid-template-columns',
    /px .*px .*px .*px/,
  );
  await page.locator('[data-category=learning]').click();
  await expect(page.locator('.template-tile')).toHaveCount(2);
  await page.locator('[data-category=all]').click();
  await page.locator('#theme-toggle').click();
  await page.screenshot({ path: 'planning/design/feedback-01-gallery-dark.png' });
  for (const width of [900, 600, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  await page.screenshot({ path: 'planning/design/feedback-01-gallery-mobile.png' });
  expect(errors).toEqual([]);
});
test('selection, modal focus, Full, draft guard and locale', async ({ page }) => {
  await openArchitecture(page);
  const card = page.locator('.graph-card[data-id=card-user-service]');
  await card.click();
  await expect(page.locator('#detail-panel')).not.toBeVisible();
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#detail-panel')).toBeVisible();
  await expect(page.locator('#panel-title')).toBeFocused();
  const before = await committedDocument(page);
  await openEditTab(page);
  await typeDocumentDraft(page, '<p>Draft body</p>');
  await expect(page.locator('#detail-locale')).toHaveCount(0);
  await page.locator('[data-action=expand]').click();
  await expect(page.locator('#detail-panel')).toHaveClass(/detail-full/);
  await page.locator('[data-action=expand]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal')).toBeVisible();
  await page.locator('[data-choice=cancel]').click();
  await expect(page.locator('#detail-panel')).toBeVisible();
  await expect(page.locator('[data-editor-source]')).toHaveText('<p>Draft body</p>');
  await page.locator('[data-action=close]').click();
  await page.locator('[data-choice=apply]').click();
  await expect(page.locator('#detail-panel')).not.toBeVisible();
  await expect(card).toBeFocused();
  expect(await committedDocument(page)).toContain('Draft body');
  await page.locator('[data-action=undo]').click();
  expect(await committedDocument(page)).toBe(before);
});
test('Home Continue preserves project and template replacement guards', async ({ page }) => {
  await openArchitecture(page);
  // A new note is committed at once and opens its Detail; the text edit happens on the canvas.
  await page.locator('[data-palette-kind=card]').click();
  await page.keyboard.press('Enter');
  await expect(page.locator('.graph-card')).toHaveCount(5);
  await page.locator('[data-action=close]').click();
  const id = await page.locator('.graph-card.selected').getAttribute('data-id');
  await setTitleFromCanvas(page, id, 'Keep me');
  await page.locator('[data-action=home]').click();
  await expect(page.locator('#home-page')).toBeVisible();
  await page.locator('[data-action=continue]').click();
  await expect(page.locator('.graph-card')).toHaveCount(5);
  await expect(page.locator('.graph-card', { hasText: 'Keep me' })).toBeVisible();
  await page.locator('[data-action=home]').click();
  await page.locator('[data-template=english]').click();
  await expect(page.locator('#modal')).toContainText('Thay thế dự án');
  await page.locator('[data-choice=cancel]').click();
  await expect(page.locator('#home-page')).toBeVisible();
  await page.locator('[data-action=continue]').click();
  await expect(page.locator('.graph-card')).toHaveCount(5);
});
test('modal backdrop, focus trap and Mermaid documentation', async ({ page }) => {
  await openArchitecture(page);
  await openDetail(page);
  await expect(page.frameLocator(READER).locator('figure.board-mermaid svg')).toBeVisible();
  await page.screenshot({ path: 'planning/design/feedback-01-detail.png' });
  for (let i = 0; i < 25; i++) await page.keyboard.press('Tab');
  expect(
    await page.evaluate(() =>
      document.querySelector('#detail-panel').contains(document.activeElement),
    ),
  ).toBe(true);
  await page.mouse.click(20, 450);
  await expect(page.locator('#detail-panel')).not.toBeVisible();
});
test('click image Fit/100%, no hover opening and nested Escape', async ({ page }) => {
  await openArchitecture(page);
  await openDetail(page);
  await openEditTab(page);
  await page.locator(IMAGE_INPUT).setInputFiles('tests/fixtures/english-endings.png');
  await expect(page.frameLocator(EDITOR_FRAME).locator('img')).toHaveCount(1);
  await applyAndContinue(page, page.getByRole('button', { name: 'Áp dụng', exact: true }));
  await page.getByRole('button', { name: 'Tổng quan', exact: true }).click();
  const image = page.frameLocator(READER).locator('img');
  await expect(image).toBeVisible();
  await image.hover();
  await expect(page.locator('.image-preview')).toHaveCount(0);
  await image.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.image-preview[open]')).toBeVisible();
  const box = await page.locator('.image-preview-image').boundingBox();
  expect(box.width).toBeLessThanOrEqual(1080);
  expect(box.height).toBeLessThanOrEqual(675);
  await page.screenshot({ path: 'planning/design/feedback-01-image-viewer.png' });
  await page
    .locator('.image-preview')
    .getByRole('button', { name: 'Kích thước gốc 100%', exact: true })
    .click();
  await expect(page.locator('.image-preview')).toHaveClass(/actual-size/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.image-preview')).toHaveCount(0);
  await expect(page.locator('#detail-panel')).toBeVisible();
  // The reader is an iframe: focus returns to the frame, not to the image inside it.
  await expect(page.locator(READER)).toBeFocused();
  // Escape typed inside the reader iframe does not reach Detail, so close it from a Detail control.
  await page.locator('#panel-title').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#detail-panel')).not.toBeVisible();
});
test('failed template loading keeps session and gallery', async ({ page }) => {
  await openArchitecture(page);
  await page.locator('[data-action=home]').click();
  await page.route('**/english-endings-example.json', (route) =>
    route.fulfill({ status: 500, body: 'failed' }),
  );
  await page.locator('[data-template=english]').click();
  await expect(page.locator('#toast')).toContainText('đọc');
  await page.locator('[data-action=continue]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
});
test('template catalog files are valid and standalone', async ({ page }) => {
  await page.goto('/?examples=all');
  const catalog = JSON.parse(await fs.readFile('assets/data/template-catalog.json', 'utf8'));
  for (const item of catalog) {
    const json = await fs.readFile(item.path, 'utf8');
    const errors = await page.evaluate(async (text) => {
      const { stage } = await import('/assets/js/json/validator.js');
      return stage(text).errors;
    }, json);
    expect(errors, item.id).toEqual([]);
    expect((await fs.stat(item.preview)).size).toBeGreaterThan(0);
  }
});

test('Mind Map image and text use select first then explicit Open', async ({ page }) => {
  await page.goto('/?examples=all');
  await page.locator('[data-template=mind]').click();
  await switchMapView(page, 'mind');
  await page.locator('[data-action=fit]').click();
  const imageNode = page.locator('.graph-card[data-id=illustration]');
  await imageNode.click();
  await expect(page.locator('#detail-panel')).not.toBeVisible();
  await imageNode.dblclick();
  await expect(page.locator('#detail-panel')).toBeVisible();
  await page.locator('[data-action=close]').click();
  const textNode = page.locator('.graph-card[data-id=english-overview]');
  await textNode.click();
  await expect(page.locator('#detail-panel')).not.toBeVisible();
  await textNode.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#detail-panel')).toBeVisible();
});

test('portrait Fit preserves ratio and tiny GIF is not upscaled or fetched', async ({ page }) => {
  await openArchitecture(page);
  await openDetail(page);
  await openEditTab(page);
  const portrait = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 1000;
    canvas.getContext('2d').fillRect(0, 0, 200, 1000);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const editorImages = page.frameLocator(EDITOR_FRAME).locator('img');
  await page.locator(IMAGE_INPUT).setInputFiles({
    name: 'portrait.png',
    mimeType: 'image/png',
    buffer: Buffer.from(portrait, 'base64'),
  });
  await expect(editorImages).toHaveCount(1);
  await page.locator(IMAGE_INPUT).setInputFiles({
    name: 'tiny.gif',
    mimeType: 'image/gif',
    buffer: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'),
  });
  await expect(editorImages).toHaveCount(2);
  await applyAndContinue(page, page.locator('#panel-body [type=submit]'));
  await page.locator('#panel-tabs button').nth(0).click();
  const images = page.frameLocator(READER).locator('img');
  await expect(images).toHaveCount(2);
  let requests = 0;
  page.on('request', () => requests++);
  await images.nth(0).focus();
  await page.keyboard.press('Space');
  const portraitBox = await page.locator('.image-preview-image').boundingBox();
  expect(portraitBox.height).toBeLessThanOrEqual(675);
  expect(portraitBox.width / portraitBox.height).toBeCloseTo(0.2, 2);
  await page.keyboard.press('Escape');
  await images.nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.image-preview-image')).toHaveJSProperty('naturalWidth', 1);
  const gifBox = await page.locator('.image-preview-image').boundingBox();
  expect(gifBox.width).toBe(1);
  expect(gifBox.height).toBe(1);
  await page.mouse.click(20, 450);
  await expect(page.locator('.image-preview')).toHaveCount(0);
  await expect(page.locator('#detail-panel')).toBeVisible();
  await expect(page.locator(READER)).toBeFocused();
  expect(requests).toBe(0);
});
