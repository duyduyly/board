import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import { speechStubScript } from './speech-stub.mjs';
import { exportMenuAction } from './ui-driver.mjs';

const PIXEL =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SPEECH = 'card-atlas:speech';
// Strip edit controls need a strip of at least 260px, so the "wide" notes are 320px.
const card = (id, x, width, extensions = {}) => ({
  id,
  title: id,
  summary: id + ' summary',
  content: '# ' + id,
  position: { x, y: 40 },
  size: { width, height: 160 },
  extensions,
});
const imageNode = {
  'card-atlas:node': { kind: 'image-text', coverImageId: 'cover' },
  'card-atlas:images': { cover: { name: 'c.png', mimeType: 'image/png', data: PIXEL } },
};
const branch = (id, source, target) => ({
  id,
  source,
  target,
  label: '',
  type: 'default',
  description: '',
  style: { color: '#64748b', line: 'solid', arrow: 'end' },
  extensions: { 'card-atlas:mind-map': { kind: 'branch' } },
});
const PROJECT = {
  version: '1.0',
  metadata: { title: 'Speech editor' },
  cards: [
    card('text', 40, 320, { 'card-atlas:node': { kind: 'card' } }),
    card('image', 440, 320, imageNode),
    card('plain', 840, 240, { 'card-atlas:node': { kind: 'card' } }),
    card('pinned', 1180, 320, {
      'card-atlas:node': { kind: 'card' },
      'card-atlas:metadata': { pinned: true },
      [SPEECH]: { text: 'Pinned words' },
    }),
  ],
  relations: [branch('r1', 'text', 'image'), branch('r2', 'text', 'pinned')],
  extensions: { 'card-atlas:mind-map': { rootId: 'text' } },
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(speechStubScript, { mode: 'local' });
  await page.goto('/?examples=all');
  await page.locator('#file-input').setInputFiles({
    name: 'speech-editor.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(PROJECT)),
  });
  await page.locator('#modal [data-choice=apply]').click();
  await expect(page.locator('.graph-card[data-id=text]')).toBeVisible();
  await page.locator('[data-action=fit]').click();
});

const stored = (page, id) =>
  page.evaluate(
    async ([cardId, key]) => {
      const { store } = await import('/assets/js/app.js');
      return store.project.cards.find((c) => c.id === cardId).extensions?.[key] ?? null;
    },
    [id, SPEECH],
  );
const undoDepth = (page) =>
  page.evaluate(async () => (await import('/assets/js/app.js')).store.undoStack.length);
const spoken = (page) => page.evaluate(() => window.__speech.spoken);
const speaker = (page, id) =>
  page.locator('.graph-card[data-id=' + id + '] .card-speak:not([data-state=empty])');
const placeholder = (page, id) =>
  page.locator('.graph-card[data-id=' + id + '] .card-speak[data-state=empty]');
const editButton = (page, id) => page.locator('.graph-card[data-id=' + id + '] .card-speak-edit');
const popover = (page) => page.locator('#card-speech-editor');
const text = (page) => page.locator('#card-speech-text');
const rate = (page) => page.locator('#card-speech-rate');
const select = (page, id) =>
  page.locator('.graph-card[data-id=' + id + ']').click({ position: { x: 4, y: 4 } });
async function openFormat(page, id) {
  const title = page.locator('.graph-card[data-id=' + id + '] [data-overview-field=title]');
  if (await title.count()) {
    await title.click();
    await page.locator('#inspector-tabs button').nth(2).click();
  } else {
    await page.locator('.graph-card[data-id=' + id + '] .card-open').click();
    await page.locator('#panel-tabs button').nth(2).click();
  }
}
const undoRedo = async (page, id) => {
  await page.locator('[data-action=undo]').first().click();
  expect(await stored(page, id)).toBeNull();
  await page.locator('[data-action=redo]').first().click();
};

test('Preview toggles to Stop while playing and closing the popover stops it', async ({ page }) => {
  await select(page, 'text');
  await placeholder(page, 'text').click();
  const preview = popover(page).locator('[data-speech-preview]');
  await text(page).fill('Hello there');
  await expect(preview).toHaveText('Nghe thử');
  await expect(preview).not.toHaveAttribute('aria-pressed');
  await preview.click();
  await expect(preview).toHaveText('Dừng đọc');
  await expect(preview).not.toHaveAttribute('aria-pressed');
  expect(await spoken(page)).toHaveLength(1);
  // A second click stops instead of restarting.
  await preview.click();
  await expect(preview).toHaveText('Nghe thử');
  await expect(preview).not.toHaveAttribute('aria-pressed');
  expect(await spoken(page)).toHaveLength(1);
  expect(await page.evaluate(() => window.__speech.active)).toBe(null);
  // Closing the popover while the preview plays stops it too.
  await preview.click();
  await expect(preview).toHaveText('Dừng đọc');
  await popover(page).locator('[data-speech-cancel]').click();
  await expect(popover(page)).toBeHidden();
  expect(await page.evaluate(() => window.__speech.active)).toBe(null);
  await placeholder(page, 'text').click();
  await expect(popover(page).locator('[data-speech-preview]')).toHaveText('Nghe thử');
});

for (const id of ['text', 'image']) {
  test(`the popover previews, applies and undoes on the ${id} note`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await expect(speaker(page, id)).toBeHidden();
    await select(page, id);
    await placeholder(page, id).click();
    await expect(popover(page)).toBeVisible();
    await expect(text(page)).toBeFocused();
    await expect(text(page)).toHaveAttribute('maxlength', '1000');
    await expect(text(page)).toHaveAttribute('aria-describedby', 'card-speech-hint');
    await expect(page.locator('#card-speech-hint')).toContainText('Tối đa 1000');
    await expect(rate(page)).toHaveAttribute('min', '0.5');
    await expect(rate(page)).toHaveAttribute('max', '2');

    // Empty draft: Preview explains instead of speaking.
    await popover(page).locator('[data-speech-preview]').click();
    await expect(page.locator('#toast')).toContainText('Hãy nhập văn bản cần đọc trước.');
    expect(await spoken(page)).toEqual([]);

    const before = await undoDepth(page);
    await text(page).fill('Hello there');
    await page.locator('#card-speech-lang').selectOption('en-GB');
    await rate(page).fill('1.5');
    // Preview speaks the draft values and commits nothing.
    await popover(page).locator('[data-speech-preview]').click();
    expect((await spoken(page))[0]).toMatchObject({
      text: 'Hello there',
      lang: 'en-GB',
      rate: 1.5,
    });
    expect(await stored(page, id)).toBeNull();
    expect(await undoDepth(page)).toBe(before);
    await expect(speaker(page, id)).toBeHidden();

    // Apply is one commit; the speaker appears.
    await popover(page).locator('[data-speech-apply]').click();
    await expect(popover(page)).not.toBeVisible();
    expect(await stored(page, id)).toEqual({ text: 'Hello there', lang: 'en-GB', rate: 1.5 });
    expect(await undoDepth(page)).toBe(before + 1);
    await expect(speaker(page, id)).toBeVisible();
    await speaker(page, id).click();
    expect((await spoken(page)).at(-1)).toMatchObject({ text: 'Hello there', lang: 'en-GB' });

    await undoRedo(page, id);
    expect(await stored(page, id)).toEqual({ text: 'Hello there', lang: 'en-GB', rate: 1.5 });
    await expect(speaker(page, id)).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('the strip edit button on a selected wide note opens the popover with the stored value', async ({
  page,
}) => {
  await select(page, 'text');
  await placeholder(page, 'text').click();
  await text(page).fill('First');
  await popover(page).locator('[data-speech-apply]').click();
  await expect(speaker(page, 'text')).toBeVisible();
  await select(page, 'text');
  await editButton(page, 'text').click();
  await expect(popover(page)).toBeVisible();
  await expect(text(page)).toHaveValue('First');
  await page.keyboard.press('Escape');
  await expect(popover(page)).not.toBeVisible();
  expect(await stored(page, 'text')).toEqual({ text: 'First' });
});

test('Format card tab opens the same popover on a default-width note', async ({ page }) => {
  await openFormat(page, 'plain');
  const open = page.locator('#speech-edit');
  await expect(open).toHaveText('Thêm phát âm');
  await open.click();
  await expect(popover(page)).toBeVisible();
  await text(page).fill('From Format');
  await popover(page).locator('[data-speech-apply]').click();
  await expect(popover(page)).not.toBeVisible();
  expect(await stored(page, 'plain')).toEqual({ text: 'From Format' });
  await expect(speaker(page, 'plain')).toBeVisible();
  await expect(open).toBeFocused();
  await expect(open).toHaveText('Sửa phát âm');
  await open.click();
  await text(page).fill('');
  await popover(page).locator('[data-speech-apply]').click();
  await expect(popover(page)).not.toBeVisible();
  await expect(open).toHaveText('Thêm phát âm');
  await expect(open).toBeFocused();
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 1000, height: 800 },
]) {
  test(`the Format trigger is in view without scrolling at ${size.width}x${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openFormat(page, 'plain');
    await expect(page.locator('#speech-edit')).toBeInViewport({ ratio: 1 });
  });
}

test('with pending Format changes the trigger guards the draft, keeps the dock and opens anchored', async ({
  page,
}) => {
  await openFormat(page, 'plain');
  const open = page.locator('#speech-edit');
  await page.locator('[name=appearance-radius]').fill('12');
  await open.click();
  await expect(page.locator('#modal')).toBeVisible();
  await page.locator('[data-choice=cancel]').click();
  await expect(popover(page)).not.toBeVisible();
  await expect(page.locator('#format-inspector')).toBeVisible();
  await expect(page.locator('[name=appearance-radius]')).toHaveValue('12');
  await page.locator('#speech-edit').click();
  await page.locator('[data-choice=discard]').click();
  await expect(popover(page)).toBeVisible();
  await expect(page.locator('#format-inspector')).toBeVisible();
  const anchor = await page.locator('#speech-edit').boundingBox();
  const box = await popover(page).boundingBox();
  expect(Math.abs(box.y - (anchor.y + anchor.height))).toBeLessThan(24);
  expect(box.x).toBeLessThanOrEqual(anchor.x + anchor.width);
  expect(box.x + box.width).toBeGreaterThanOrEqual(anchor.x);
  await page.keyboard.press('Escape');
  await expect(popover(page)).not.toBeVisible();
  await expect(page.locator('#speech-edit')).toBeFocused();
});

test('rate 3: Preview and Apply report the field, speak nothing and commit nothing', async ({
  page,
}) => {
  await select(page, 'text');
  await placeholder(page, 'text').click();
  await text(page).fill('Some words');
  await rate(page).fill('3');
  const before = await undoDepth(page);
  await popover(page).locator('[data-speech-preview]').click();
  expect(await spoken(page)).toEqual([]);
  await expect(rate(page)).toHaveJSProperty('validity.valid', false);
  await expect(rate(page)).toBeFocused();
  await popover(page).locator('[data-speech-apply]').click();
  await expect(popover(page)).toBeVisible();
  expect(await stored(page, 'text')).toBeNull();
  expect(await undoDepth(page)).toBe(before);
});

test('clearing the text removes the key from the export and hides the speaker', async ({
  page,
}) => {
  await select(page, 'text');
  await placeholder(page, 'text').click();
  await text(page).fill('Keep me');
  await popover(page).locator('[data-speech-apply]').click();
  await expect(speaker(page, 'text')).toBeVisible();
  await select(page, 'text');
  await editButton(page, 'text').click();
  await text(page).fill('');
  await popover(page).locator('[data-speech-apply]').click();
  await expect(speaker(page, 'text')).toBeHidden();
  expect(await stored(page, 'text')).toBeNull();
  const download = page.waitForEvent('download');
  await page.locator('#project-menu > summary').click();
  await exportMenuAction(page, 'export');
  const exported = JSON.parse(await fs.readFile(await (await download).path(), 'utf8'));
  expect(exported.cards.find((c) => c.id === 'text').extensions ?? {}).not.toHaveProperty(SPEECH);
});

test('Escape and Cancel with a dirty draft close like the date editor and commit nothing', async ({
  page,
}) => {
  await select(page, 'text');
  await placeholder(page, 'text').click();
  await text(page).fill('Draft words');
  const before = await undoDepth(page);
  await page.keyboard.press('Escape');
  await expect(popover(page)).not.toBeVisible();
  expect(await stored(page, 'text')).toBeNull();
  await placeholder(page, 'text').click();
  await expect(text(page)).toHaveValue('');
  await text(page).fill('Another draft');
  await popover(page).locator('[data-speech-cancel]').click();
  await expect(popover(page)).not.toBeVisible();
  expect(await stored(page, 'text')).toBeNull();
  expect(await undoDepth(page)).toBe(before);
});

test('a pinned note has no edit button, a pinned note without speech has no placeholder, the speaker plays', async ({
  page,
}) => {
  await select(page, 'pinned');
  await expect(editButton(page, 'pinned')).toBeHidden();
  await expect(speaker(page, 'pinned')).toBeVisible();
  await speaker(page, 'pinned').click();
  expect((await spoken(page)).at(-1)).toMatchObject({ text: 'Pinned words', lang: 'en-US' });
  await expect(popover(page)).not.toBeVisible();
  expect(await stored(page, 'pinned')).toEqual({ text: 'Pinned words' });
});

test('Mind Map offers no speech editing', async ({ page }) => {
  await page.locator('[data-map-view=mind]').click();
  if (await page.locator('#mind-convert-root').isVisible())
    await page.locator('[data-choice=apply]').click();
  await expect(page.locator('[data-map-view=mind]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-action=fit]').click();
  await expect(page.locator('.card-speak:visible, .card-speak-edit:visible')).toHaveCount(0);
  await page.locator('.graph-card[data-id=text] [data-overview-field=title]').click();
  await page.locator('#inspector-tabs button').nth(2).click();
  await expect(page.locator('#speech-edit')).toHaveCount(0);
});

test('an outside click keeps a dirty popover open and refocuses the text; Escape discards', async ({
  page,
}) => {
  await select(page, 'text');
  await placeholder(page, 'text').click();
  await text(page).fill('Typed words');
  await page.locator('#card-speech-lang').focus();
  await page.mouse.click(5, 5);
  await expect(popover(page)).toBeVisible();
  await expect(text(page)).toHaveValue('Typed words');
  await expect(text(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(popover(page)).not.toBeVisible();
  expect(await stored(page, 'text')).toBeNull();
  // A clean popover still closes on an outside click.
  await placeholder(page, 'text').click();
  await page.mouse.click(5, 5);
  await expect(popover(page)).not.toBeVisible();
});
