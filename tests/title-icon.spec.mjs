import fs from 'node:fs/promises';
import zlib from 'node:zlib';
import { test, expect } from '@playwright/test';
import { exportMenuAction, locale, theme, view } from './ui-driver.mjs';

const ICON_EXT = 'card-atlas:title-icon';
const PIN = { 'card-atlas:metadata': { pinned: true } };
const PNG_URL = new URL('./fixtures/status-icon.png', import.meta.url);
const MAX_SIDE = 64;
const MAX_DATA_URL = 65536;

const card = (page, id) => page.locator(`.graph-card[data-id="${id}"]`);
const heading = (page, id) => card(page, id).locator('h3');
const dock = (page) => page.locator('#format-inspector');
const field = (page) => dock(page).locator('.title-icon-field');
const choose = (page) => dock(page).locator('button.title-icon-choose');
const remove = (page) => dock(page).locator('button.title-icon-remove');
const swatch = (page) => dock(page).locator('.title-icon-swatch');
const noIcon = (page) => dock(page).locator('.title-icon-none');
const iconError = (page) => dock(page).locator('.title-icon-error');
const apply = (page) => dock(page).locator('[data-overview-apply]');
const modal = (page) => page.locator('#modal');
const tabs = (page) => page.locator('#inspector-tabs button');

const project = (extra = []) => ({
  version: '1.0',
  metadata: { title: 'Title icons' },
  cards: [
    { id: 'a', title: 'Alpha', content: '', position: { x: 0, y: 0 } },
    { id: 'b', title: 'Beta', content: '', position: { x: 400, y: 0 } },
    { id: 'p', title: 'Pinned', content: '', position: { x: 800, y: 0 }, extensions: PIN },
    ...extra,
  ],
  relations: [{ id: 'ab', source: 'a', target: 'b' }],
});

async function load(page, json = project()) {
  await page.goto('/?examples=all');
  await page.locator('#file-input').setInputFiles({
    name: 'icons.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(json)),
  });
  await page.locator('#modal [data-choice=apply]').click();
  await expect(modal(page)).not.toBeVisible();
  await expect(card(page, 'a')).toBeVisible();
}
// Opens the Format dock on the Text tab of a note through its visible title.
async function openText(page, id = 'a') {
  await card(page, id).locator('[data-overview-field=title]').click();
  await expect(field(page)).toBeVisible();
}
async function pick(page, file) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), choose(page).click()]);
  await chooser.setFiles(file);
}
const pngFile = async () => ({
  name: 'icon.png',
  mimeType: 'image/png',
  buffer: await fs.readFile(PNG_URL),
});
const stored = (page, id = 'a') =>
  page.evaluate(
    async ([cardId, key]) =>
      (await import('/assets/js/app.js')).store.project.cards.find((c) => c.id === cardId)
        .extensions?.[key]?.src ?? null,
    [id, ICON_EXT],
  );
const projectJson = (page) =>
  page.evaluate(async () => JSON.stringify((await import('/assets/js/app.js')).store.project));
const undoDepth = (page) =>
  page.evaluate(async () => (await import('/assets/js/app.js')).store.undoStack.length);

function crc32(buf) {
  let c;
  let crc = 0xffffffff;
  for (const byte of buf) {
    c = (crc ^ byte) & 0xff;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
// A size x size RGB PNG built in memory (a gradient, so the resized icon is a real picture).
function bigPng(size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      const at = y * (size * 3 + 1) + 1 + x * 3;
      rows[at] = x % 256;
      rows[at + 1] = y % 256;
      rows[at + 2] = (x * y) % 256;
    }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const decodeSize = (page, src) =>
  page.evaluate(async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  }, src);
const svgText = (src) => Buffer.from(src.split(',')[1], 'base64').toString('utf8');

test('upload preview, Apply shows the icon on Note Board and Mind Map, Remove clears it', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await load(page);
  await openText(page);
  await expect(
    dock(page).locator('[data-overview-section=inspectorTitleIconSection]'),
  ).toBeVisible();
  await expect(remove(page)).toBeHidden();
  await expect(noIcon(page)).toHaveText('Chưa có biểu tượng');
  await expect(noIcon(page)).toBeVisible();
  await expect(swatch(page)).toBeHidden();
  await expect(apply(page)).toBeDisabled();
  await pick(page, await pngFile());
  await expect(swatch(page)).toHaveAttribute('data-title-icon', '');
  await expect(swatch(page)).toBeVisible();
  await expect(swatch(page)).toHaveAttribute('role', 'img');
  await expect(swatch(page)).toHaveAttribute('aria-label', 'Biểu tượng tiêu đề');
  await expect(noIcon(page)).toBeHidden();
  await expect(remove(page)).toBeVisible();
  await expect(dock(page).locator('.overview-preview')).toHaveAttribute('data-title-icon', '');
  await expect(iconError(page)).toHaveText('');
  // The picture is only a draft until Apply.
  expect(await stored(page)).toBeNull();
  await expect(heading(page, 'a')).not.toHaveAttribute('data-title-icon', '');
  await expect(apply(page)).toBeEnabled();
  await apply(page).click();
  await expect(heading(page, 'a')).toHaveAttribute('data-title-icon', '');
  const src = await stored(page);
  expect(src).toMatch(/^data:image\/(png|webp);base64,/);
  await expect(heading(page, 'b')).not.toHaveAttribute('data-title-icon', '');
  await view(page, 'mind');
  await expect(heading(page, 'a')).toHaveAttribute('data-title-icon', '');
  await view(page, 'card');
  await expect(heading(page, 'a')).toHaveAttribute('data-title-icon', '');

  await openText(page);
  await remove(page).click();
  await expect(noIcon(page)).toBeVisible();
  await expect(choose(page)).toBeFocused();
  await expect(remove(page)).toBeHidden();
  await apply(page).click();
  await expect(heading(page, 'a')).not.toHaveAttribute('data-title-icon', '');
  expect(await stored(page)).toBeNull();
  expect(errors).toEqual([]);
});

test('a large PNG is stored downscaled to at most 64px and 64 KiB', async ({ page }) => {
  await load(page);
  await openText(page);
  await pick(page, { name: 'big.png', mimeType: 'image/png', buffer: bigPng(512) });
  await expect(swatch(page)).toHaveAttribute('data-title-icon', '');
  await apply(page).click();
  const src = await stored(page);
  expect(src).toMatch(/^data:image\/(png|webp);base64,/);
  expect(src.length).toBeLessThanOrEqual(MAX_DATA_URL);
  const size = await decodeSize(page, src);
  expect(size.width).toBeLessThanOrEqual(MAX_SIDE);
  expect(size.height).toBeLessThanOrEqual(MAX_SIDE);
  expect(Math.max(size.width, size.height)).toBe(MAX_SIDE);
});

test('an SVG is stored sanitized without script content', async ({ page }) => {
  await load(page);
  await openText(page);
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><script>alert(1)</script><rect width="10" height="10" fill="red" onclick="alert(2)"/></svg>';
  await pick(page, { name: 'icon.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
  await expect(swatch(page)).toHaveAttribute('data-title-icon', '');
  await apply(page).click();
  const src = await stored(page);
  expect(src).toMatch(/^data:image\/svg\+xml;base64,/);
  const text = svgText(src);
  expect(text).toContain('<rect');
  expect(text).not.toMatch(/<script|onclick|alert/i);
});

test('a too-large SVG and a non-image show an error and change nothing', async ({ page }) => {
  await load(page);
  await openText(page);
  const before = await projectJson(page);
  const big =
    '<svg xmlns="http://www.w3.org/2000/svg"><!--' +
    'x'.repeat(70 * 1024) +
    '--><rect width="1" height="1"/></svg>';
  await pick(page, { name: 'big.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(big) });
  await expect(iconError(page)).toBeVisible();
  await expect(iconError(page)).toHaveAttribute('role', 'status');
  await expect(iconError(page)).toContainText('Tệp ảnh quá lớn');
  await expect(swatch(page)).not.toHaveAttribute('data-title-icon', '');
  await expect(apply(page)).toBeDisabled();

  await pick(page, { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(iconError(page)).toContainText('Không đọc được ảnh');
  await expect(swatch(page)).not.toHaveAttribute('data-title-icon', '');
  await expect(apply(page)).toBeDisabled();

  // A later valid pick clears the error.
  await pick(page, await pngFile());
  await expect(iconError(page)).toHaveText('');
  await expect(swatch(page)).toHaveAttribute('data-title-icon', '');
  expect(await projectJson(page)).toBe(before);
});

test('Apply, Undo and Redo move the icon one step each', async ({ page }) => {
  await load(page);
  const depth = await undoDepth(page);
  await openText(page);
  await pick(page, await pngFile());
  await apply(page).click();
  const src = await stored(page);
  expect(src).not.toBeNull();
  expect(await undoDepth(page)).toBe(depth + 1);
  await page.keyboard.press('Control+z');
  await expect(heading(page, 'a')).not.toHaveAttribute('data-title-icon', '');
  expect(await stored(page)).toBeNull();
  expect(await undoDepth(page)).toBe(depth);
  await page.keyboard.press('Control+Shift+z');
  await expect(heading(page, 'a')).toHaveAttribute('data-title-icon', '');
  expect(await stored(page)).toBe(src);
  expect(await undoDepth(page)).toBe(depth + 1);
});

test('draft guard: closing the dock and switching notes ask first; Cancel keeps, Discard drops', async ({
  page,
}) => {
  await load(page);
  await openText(page);
  await pick(page, await pngFile());
  await expect(swatch(page)).toHaveAttribute('data-title-icon', '');
  // Escape from the dock chrome never drops the draft silently.
  await page.locator('#inspector-close').focus();
  await page.keyboard.press('Escape');
  await expect(swatch(page)).toHaveAttribute('data-title-icon', '');
  expect(await stored(page)).toBeNull();
  await page.locator('#inspector-close').click();
  await expect(modal(page)).toBeVisible();
  await modal(page).locator('[data-choice=cancel]').click();
  await expect(modal(page)).not.toBeVisible();
  await expect(swatch(page)).toHaveAttribute('data-title-icon', '');
  expect(await stored(page)).toBeNull();

  await card(page, 'b').locator('[data-overview-field=title]').click();
  await expect(modal(page)).toBeVisible();
  await modal(page).locator('[data-choice=cancel]').click();
  await expect(swatch(page)).toHaveAttribute('data-title-icon', '');

  await card(page, 'b').locator('[data-overview-field=title]').click();
  await expect(modal(page)).toBeVisible();
  await modal(page).locator('[data-choice=discard]').click();
  await expect(modal(page)).not.toBeVisible();
  expect(await stored(page)).toBeNull();
  expect(await stored(page, 'b')).toBeNull();
  await openText(page, 'a');
  await expect(swatch(page)).not.toHaveAttribute('data-title-icon', '');
});

test('the section heading is visible in the Timeline popup editor and fits a 900px viewport', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'title-icon-project.json',
    mimeType: 'application/json',
    buffer: await fs.readFile(new URL('./fixtures/title-icon-project.json', import.meta.url)),
  });
  await page
    .locator('[data-choice=apply]')
    .click({ timeout: 2000 })
    .catch(() => {});
  await page.locator('[data-map-view=timeline]').click();
  await page.locator('#timeline-view li.timeline-entry h3').first().click();
  const popup = page.locator('#card-overview-editor[open]');
  await expect(popup).toBeVisible();
  await expect(popup.locator('.title-icon-field')).toBeVisible();
  const label = popup.locator('[data-overview-section=inspectorTitleIconSection]');
  await expect(label).toBeVisible();
  await expect(label).toHaveText('Biểu tượng tiêu đề');
  const box = await popup.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
});

test('image notes render no title, so the Text tab offers no title icon section', async ({
  page,
}) => {
  const image = {
    name: 'cover.png',
    mimeType: 'image/png',
    data: (await fs.readFile('tests/fixtures/english-endings.png')).toString('base64'),
  };
  await load(
    page,
    project([
      {
        id: 'img',
        title: 'Picture',
        content: '',
        position: { x: 0, y: 300 },
        size: { width: 260, height: 220 },
        extensions: {
          'card-atlas:node': { kind: 'image', coverImageId: 'cover' },
          'card-atlas:images': { cover: image },
        },
      },
    ]),
  );
  await card(page, 'img').click();
  await page.locator('#project-menu > summary').click();
  await page.locator('[data-action=inspector]').first().click();
  await tabs(page).nth(1).click();
  await expect(dock(page).locator('#overview-field')).toBeVisible();
  await expect(field(page)).toBeHidden();
  await expect(
    dock(page).locator('[data-overview-section=inspectorTitleIconSection]'),
  ).toBeHidden();
});

test('a pinned note keeps the Text tab disabled', async ({ page }) => {
  await load(page);
  await card(page, 'p').click();
  await page.locator('#project-menu > summary').click();
  await page.locator('[data-action=inspector]').first().click();
  await expect(tabs(page).nth(1)).toBeDisabled();
  await expect(field(page)).toBeHidden();
});

for (const size of [12, 72]) {
  test(`Fit keeps the title with its icon inside the card at ${size}px; manual size is unchanged`, async ({
    page,
  }) => {
    const typography = { 'card-atlas:typography': { title: { fontSize: size } } };
    await load(
      page,
      project([
        {
          id: 'f',
          title: 'Fit title that wraps over a few lines of text',
          content: '',
          position: { x: 0, y: 150 },
          extensions: { 'card-atlas:appearance': { sizeMode: 'fit' }, ...typography },
        },
        {
          id: 'm',
          title: 'Manual title',
          content: '',
          position: { x: 500, y: 150 },
          extensions: { 'card-atlas:appearance': { sizeMode: 'manual' }, ...typography },
        },
      ]),
    );
    const manualBefore = await card(page, 'm').boundingBox();
    for (const id of ['f', 'm']) {
      await openText(page, id);
      await pick(page, await pngFile());
      await expect(swatch(page)).toHaveAttribute('data-title-icon', '');
      await apply(page).click();
      await expect(heading(page, id)).toHaveAttribute('data-title-icon', '');
    }
    const box = await card(page, 'f').boundingBox();
    const title = await heading(page, 'f').boundingBox();
    expect(title.x).toBeGreaterThanOrEqual(box.x - 1);
    expect(title.y).toBeGreaterThanOrEqual(box.y - 1);
    expect(title.x + title.width).toBeLessThanOrEqual(box.x + box.width + 1);
    expect(title.y + title.height).toBeLessThanOrEqual(box.y + box.height + 1);
    const manualAfter = await card(page, 'm').boundingBox();
    expect(manualAfter.width).toBeCloseTo(manualBefore.width, 0);
    expect(manualAfter.height).toBeCloseTo(manualBefore.height, 0);
  });
}

test('export contains card-atlas:title-icon.src and a reimport shows the icon', async ({
  page,
}) => {
  await load(page);
  await openText(page);
  await pick(page, await pngFile());
  await apply(page).click();
  const src = await stored(page);
  const download = page.waitForEvent('download');
  await exportMenuAction(page, 'export');
  const json = JSON.parse(await fs.readFile(await (await download).path(), 'utf8'));
  expect(json.cards.find((c) => c.id === 'a').extensions[ICON_EXT]).toEqual({ src });

  await page.goto('/?examples=all');
  await page.locator('#file-input').setInputFiles({
    name: 'again.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(json)),
  });
  await page.locator('#modal [data-choice=apply]').click();
  await expect(heading(page, 'a')).toHaveAttribute('data-title-icon', '');
  expect(await stored(page)).toBe(src);
});

for (const [lang, labels] of [
  ['vi', ['Biểu tượng tiêu đề', 'Chọn ảnh…', 'Bỏ biểu tượng']],
  ['en', ['Title icon', 'Choose image…', 'Remove icon']],
]) {
  for (const mode of ['light', 'dark']) {
    test(`labels and icon render in ${lang} ${mode}`, async ({ page }) => {
      await load(page);
      if (lang === 'en') await locale(page, 'en');
      if (mode === 'dark') await theme(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
      await openText(page);
      await expect(
        dock(page).locator('[data-overview-section=inspectorTitleIconSection]'),
      ).toContainText(labels[0]);
      await expect(choose(page)).toContainText(labels[1]);
      await pick(page, await pngFile());
      await expect(remove(page)).toContainText(labels[2]);
      const image = await swatch(page).evaluate(
        (el) => window.getComputedStyle(el).backgroundImage,
      );
      expect(image).toContain('data:image');
      const box = await swatch(page).boundingBox();
      expect(box.width).toBeGreaterThan(8);
      expect(box.height).toBeGreaterThan(8);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
      expect(overflow).toBe(true);
    });
  }
}
