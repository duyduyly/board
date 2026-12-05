import { test, expect } from '@playwright/test';
import { locale } from './ui-driver.mjs';

// Title icon row in the bulk Format form. Drives only visible controls; the store is read through a
// read-only dynamic import.

const TITLE_ICON = 'card-atlas:title-icon';
const APPEARANCE = 'card-atlas:appearance';
const TYPOGRAPHY = 'card-atlas:typography';
const METADATA = 'card-atlas:metadata';
const FIXTURE = 'tests/fixtures/status-icon.png';
// 1x1 PNG, valid as a stored icon; differs from the picked fixture (which is re-encoded at upload).
const OTHER_ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const SIZES = { title: { fontSize: 16 }, summary: { fontSize: 12 }, type: { fontSize: 10 } };
const note = (id, x, y, extensions = {}) => ({
  id,
  title: 'Note ' + id,
  summary: 'Summary ' + id,
  type: 'test',
  tags: [],
  content: '# ' + id,
  position: { x, y },
  size: { width: 220, height: 160 },
  style: { backgroundColor: '#FFF2B0', textColor: '#203047' },
  extensions: { [TYPOGRAPHY]: SIZES, ...extensions },
});

// a: plain; b: pinned; c: Fit; e: plain.
const cards = () => [
  note('a', 50, 50),
  note('b', 320, 50, { [METADATA]: { pinned: true } }),
  // A large title that nearly fills its lines, so the icon wraps one more word and the fitted size grows.
  {
    ...note('c', 590, 50, {
      [APPEARANCE]: { sizeMode: 'fit' },
      [TYPOGRAPHY]: { ...SIZES, title: { fontSize: 32 } },
    }),
    title: 'Note c title nearly fills',
  },
  note('e', 50, 300),
];

function projectOf(list) {
  return {
    version: '1.0',
    metadata: { title: 'Title icon bulk', description: '' },
    canvas: { zoom: 1, position: { x: 40, y: 30 } },
    cards: list,
    relations: [],
    extensions: {
      'card-atlas:mind-map': { rootId: list[0].id },
      'card-atlas:views': {
        mindMap: {
          positions: Object.fromEntries(list.map((c) => [c.id, { ...c.position }])),
          sizes: Object.fromEntries(list.map((c) => [c.id, { ...c.size }])),
          viewport: { zoom: 1, position: { x: 40, y: 30 } },
        },
      },
    },
  };
}

async function load(page, list = cards()) {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'bulk.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(projectOf(list))),
  });
  await page.locator('[data-choice=apply]').click();
  await expect(page.locator('.graph-card')).toHaveCount(list.length);
  await locale(page, 'en');
}

const card = (page, id) => page.locator(`.graph-card[data-id="${id}"]`);
const model = (page) =>
  page.evaluate(async () => {
    const { store } = await import('/assets/js/app.js');
    return JSON.parse(JSON.stringify(store.project));
  });
const depth = (page) =>
  page.evaluate(async () => (await import('/assets/js/app.js')).store.undoStack.length);
const byId = (project, id) => project.cards.find((c) => c.id === id);
const iconOf = (project, id) => byId(project, id).extensions?.[TITLE_ICON]?.src ?? null;

async function pick(page, id, additive) {
  const box = await card(page, id).boundingBox();
  if (additive) await page.keyboard.down('Shift');
  await card(page, id).click({ position: { x: 25, y: box.height - 24 } });
  if (additive) await page.keyboard.up('Shift');
}
async function openBulk(page, ids) {
  for (const [i, id] of ids.entries()) await pick(page, id, i > 0);
  await expect(page.locator('.graph-card.selected')).toHaveCount(ids.length);
  await page.locator('#selection-tools [data-action=selection-format]').click();
  await expect(bulk(page)).toBeVisible();
}
const bulk = (page) => page.locator('#inspector-bulk form.bulk-format');
const iconRow = (page) =>
  bulk(page).locator('.bulk-format-row', { has: page.locator('[name="titleIcon"]') });
const apply = (page) => bulk(page).locator('button.primary');

async function chooseFile(page, file, trigger = 'click') {
  const chooser = page.waitForEvent('filechooser');
  const button = iconRow(page).locator('button.title-icon-choose');
  if (trigger === 'click') await button.click();
  else {
    await button.focus();
    await page.keyboard.press('Enter');
  }
  await (await chooser).setFiles(file);
}

test('Choose + Apply sets the icon on unpinned notes only, one Undo restores, Fit note refits', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await load(page);
  await openBulk(page, ['a', 'b', 'c']);
  await expect(bulk(page).locator('.bulk-format-scope')).toContainText('2');
  await expect(bulk(page).locator('.bulk-format-scope')).toContainText('1');
  await expect(iconRow(page).locator('label')).toContainText('Title icon');
  await expect(iconRow(page).locator('.bulk-format-mixed')).toHaveCount(0);
  await expect(iconRow(page).locator('.title-icon-swatch')).toBeHidden();
  const before = await model(page);
  const steps = await depth(page);

  await chooseFile(page, FIXTURE);
  await expect(iconRow(page).locator('.title-icon-swatch')).toBeVisible();
  await expect(iconRow(page)).toHaveAttribute('data-changed', '');
  await expect(apply(page)).toBeEnabled();
  // Nothing is committed before Apply.
  expect(await model(page)).toEqual(before);

  await apply(page).click();
  await expect(apply(page)).toBeDisabled();
  expect(await depth(page)).toBe(steps + 1);
  const after = await model(page);
  const icon = iconOf(after, 'a');
  expect(icon).toMatch(/^data:image\/(png|webp);base64,/);
  expect(iconOf(after, 'c')).toBe(icon);
  expect(iconOf(after, 'b')).toBeNull();
  expect(iconOf(after, 'e')).toBeNull();
  expect(byId(after, 'b')).toEqual(byId(before, 'b'));
  // The Fit note is measured with the icon; the plain note keeps its size.
  expect(byId(after, 'c').size).not.toEqual(byId(before, 'c').size);
  expect(byId(after, 'a').size).toEqual(byId(before, 'a').size);
  await expect(card(page, 'a').locator('h3[data-title-icon]')).toHaveCount(1);
  await expect(card(page, 'b').locator('h3[data-title-icon]')).toHaveCount(0);

  await page.locator('[data-action=undo]').first().click();
  expect(await model(page)).toEqual(before);
  expect(await depth(page)).toBe(steps);
  expect(errors).toEqual([]);
});

test('Differing icons show Mixed; Remove clears every unpinned note in one Undo step', async ({
  page,
}) => {
  const list = cards();
  list[0].extensions[TITLE_ICON] = { src: OTHER_ICON };
  list[1].extensions[TITLE_ICON] = { src: OTHER_ICON };
  await load(page, list);
  await openBulk(page, ['a', 'b', 'c', 'e']);
  await expect(iconRow(page).locator('.bulk-format-mixed')).toHaveText('Mixed');
  const before = await model(page);
  const steps = await depth(page);

  await iconRow(page).locator('button.title-icon-remove').click();
  await expect(iconRow(page).locator('.title-icon-swatch')).toBeHidden();
  await expect(iconRow(page).locator('button.title-icon-remove')).toBeDisabled();
  await apply(page).click();
  await expect(apply(page)).toBeDisabled();
  expect(await depth(page)).toBe(steps + 1);
  const after = await model(page);
  for (const id of ['a', 'c', 'e']) expect(iconOf(after, id)).toBeNull();
  // The pinned note keeps its icon.
  expect(iconOf(after, 'b')).toBe(OTHER_ICON);
  await expect(iconRow(page).locator('.bulk-format-mixed')).toHaveCount(0);

  await page.locator('[data-action=undo]').first().click();
  expect(await model(page)).toEqual(before);
  expect(await depth(page)).toBe(steps);
});

test('An unreadable file shows an error line and changes nothing', async ({ page }) => {
  await load(page);
  await openBulk(page, ['a', 'c', 'e']);
  const before = await model(page);
  const steps = await depth(page);

  await chooseFile(page, {
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  });
  const error = iconRow(page).locator('.title-icon-error');
  await expect(error).toBeVisible();
  await expect(error).toHaveText(/could not be read/i);
  await expect(iconRow(page).locator('.title-icon-swatch')).toBeHidden();
  await expect(apply(page)).toBeDisabled();
  expect(await model(page)).toEqual(before);
  expect(await depth(page)).toBe(steps);

  // A later valid pick clears the error line.
  await chooseFile(page, FIXTURE);
  await expect(error).toBeHidden();
  await expect(apply(page)).toBeEnabled();
});

test('Keyboard path: Enter on Choose, then Apply with the keyboard', async ({ page }) => {
  await load(page);
  await openBulk(page, ['a', 'e']);
  const steps = await depth(page);
  await chooseFile(page, FIXTURE, 'keyboard');
  await expect(iconRow(page).locator('.title-icon-swatch')).toBeVisible();
  await apply(page).focus();
  await page.keyboard.press('Enter');
  await expect(apply(page)).toBeDisabled();
  expect(await depth(page)).toBe(steps + 1);
  const after = await model(page);
  expect(iconOf(after, 'a')).not.toBeNull();
  expect(iconOf(after, 'e')).toBe(iconOf(after, 'a'));
  // The Remove button is reachable and enabled once the notes share an icon.
  await iconRow(page).locator('button.title-icon-remove').focus();
  await expect(iconRow(page).locator('button.title-icon-remove')).toBeEnabled();
  await expect(iconRow(page).locator('button.title-icon-remove')).toBeFocused();
});

test('Switching locale keeps the pending icon and the form still applies', async ({ page }) => {
  await load(page);
  await openBulk(page, ['a', 'e']);
  await chooseFile(page, FIXTURE);
  await expect(iconRow(page).locator('.title-icon-swatch')).toBeVisible();
  await page.locator('#locale').selectOption('vi');
  await expect(iconRow(page).locator('label')).toContainText('Biểu tượng tiêu đề');
  await expect(iconRow(page).locator('.title-icon-swatch')).toBeVisible();
  await expect(iconRow(page)).toHaveAttribute('data-changed', '');
  await expect(apply(page)).toBeEnabled();
  await apply(page).click();
  await expect(apply(page)).toBeDisabled();
  const after = await model(page);
  expect(iconOf(after, 'a')).not.toBeNull();
  expect(iconOf(after, 'e')).toBe(iconOf(after, 'a'));
});

test('Remove clears a shared icon from every unpinned note in one Undo step', async ({ page }) => {
  const list = cards();
  for (const c of list) c.extensions[TITLE_ICON] = { src: OTHER_ICON };
  await load(page, list);
  await openBulk(page, ['a', 'b', 'c', 'e']);
  await expect(iconRow(page).locator('.bulk-format-mixed')).toHaveCount(0);
  await expect(iconRow(page).locator('.title-icon-swatch')).toBeVisible();
  const before = await model(page);
  const steps = await depth(page);

  await iconRow(page).locator('button.title-icon-remove').click();
  await expect(iconRow(page).locator('.title-icon-swatch')).toBeHidden();
  await apply(page).click();
  await expect(apply(page)).toBeDisabled();
  expect(await depth(page)).toBe(steps + 1);
  const after = await model(page);
  for (const id of ['a', 'c', 'e']) expect(iconOf(after, id)).toBeNull();
  expect(iconOf(after, 'b')).toBe(OTHER_ICON);

  await page.locator('[data-action=undo]').first().click();
  expect(await model(page)).toEqual(before);
  expect(await depth(page)).toBe(steps);
});

test('Icon row is stacked: label first, then state, Choose and Remove, reset last', async ({
  page,
}) => {
  await load(page);
  await openBulk(page, ['a', 'e']);
  const row = iconRow(page);
  await expect(row.locator('.title-icon-none')).toHaveText('No icon');
  await expect(row.locator('label button')).toHaveCount(0);
  await expect(row.locator('.title-icon-swatch')).toBeHidden();
  const label = await row.locator('label').boundingBox();
  const choose = await row.locator('button.title-icon-choose').boundingBox();
  expect(choose.y).toBeGreaterThan(label.y + label.height - 1);

  await chooseFile(page, FIXTURE);
  const swatch = row.locator('.title-icon-swatch');
  await expect(swatch).toHaveAttribute('role', 'img');
  await expect(swatch).toHaveAttribute('aria-label', 'Title icon');
  await expect(row.locator('.title-icon-none')).toBeHidden();
  const remove = await row.locator('button.title-icon-remove').boundingBox();
  const reset = await row.locator('.bulk-format-reset').boundingBox();
  expect(reset.x).toBeGreaterThan(remove.x + remove.width - 1);
  const dock = await bulk(page).boundingBox();
  expect(reset.x + reset.width).toBeLessThanOrEqual(dock.x + dock.width);
});
