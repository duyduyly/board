import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { exportMenuAction, locale, view as switchView } from './ui-driver.mjs';

// E080: Bulk format for two or more selected notes (selection bar Format button + Note tab).
// Drives only visible controls; the store is read through a read-only dynamic import.

const APPEARANCE = 'card-atlas:appearance';
const TYPOGRAPHY = 'card-atlas:typography';
const METADATA = 'card-atlas:metadata';
const NODE = 'card-atlas:node';

// Whole-number sizes keep untouched size inputs valid; the default 14.5 title size is covered by
// its own test below.
const SIZES = { title: { fontSize: 16 }, summary: { fontSize: 12 }, type: { fontSize: 10 } };
const withSizes = (extensions) => {
  const typography = extensions[TYPOGRAPHY] ?? {};
  return {
    ...extensions,
    [TYPOGRAPHY]: Object.fromEntries(
      Object.keys(SIZES).map((f) => [f, { ...SIZES[f], ...typography[f] }]),
    ),
  };
};

const note = (id, x, y, style = {}, extensions = {}, extra = {}) => ({
  id,
  title: 'Note ' + id,
  summary: 'Summary ' + id,
  type: 'test',
  tags: [],
  content: '# ' + id,
  position: { x, y },
  size: { width: 220, height: 160 },
  style: { backgroundColor: '#FFF2B0', textColor: '#203047', ...style },
  extensions: withSizes(extensions),
  ...extra,
});

function projectOf(cards, relations = []) {
  return {
    version: '1.0',
    metadata: { title: 'Bulk format', description: '' },
    canvas: { zoom: 1, position: { x: 40, y: 30 } },
    cards,
    relations,
    extensions: {
      'card-atlas:mind-map': { rootId: cards[0].id },
      'card-atlas:views': {
        mindMap: {
          positions: Object.fromEntries(cards.map((c) => [c.id, { ...c.position }])),
          sizes: Object.fromEntries(cards.map((c) => [c.id, { ...c.size }])),
          viewport: { zoom: 1, position: { x: 40, y: 30 } },
        },
      },
    },
  };
}

// a: plain; b: pinned; c: Fit with per-field text colour; d: transparent background; e: plain.
function mixedCards() {
  return [
    note('a', 50, 50),
    note('b', 320, 50, { backgroundColor: '#E3EFE8' }, { [METADATA]: { pinned: true } }),
    note(
      'c',
      590,
      50,
      { backgroundColor: '#E3EFE8' },
      {
        [APPEARANCE]: { sizeMode: 'fit' },
        [TYPOGRAPHY]: { title: { color: '#0000FF' } },
      },
    ),
    note(
      'd',
      860,
      50,
      { backgroundColor: '#E8F0FB' },
      { [APPEARANCE]: { backgroundTransparent: true } },
    ),
    note('e', 50, 300),
  ];
}

const branches = (cards) =>
  cards.slice(1).map((c) => ({
    id: 'r-' + c.id,
    source: cards[0].id,
    target: c.id,
    extensions: { 'card-atlas:mind-map': { kind: 'branch' } },
  }));

async function load(page, project) {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'bulk.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page.locator('[data-choice=apply]').click();
  await expect(page.locator('.graph-card')).toHaveCount(project.cards.length);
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

async function pick(page, id, additive) {
  const box = await card(page, id).boundingBox();
  if (additive) await page.keyboard.down('Shift');
  await card(page, id).click({ position: { x: 25, y: box.height - 24 } });
  if (additive) await page.keyboard.up('Shift');
}
async function select(page, ids) {
  for (const [i, id] of ids.entries()) await pick(page, id, i > 0);
  await expect(page.locator('.graph-card.selected')).toHaveCount(ids.length);
}
async function openBulk(page) {
  await page.locator('#selection-tools [data-action=selection-format]').click();
  await expect(page.locator('#inspector-bulk form.bulk-format')).toBeVisible();
}
const bulk = (page) => page.locator('#inspector-bulk form.bulk-format');
const rowOf = (page, name) =>
  bulk(page).locator('.bulk-format-row', { has: page.locator(`[name="${name}"]`) });
const apply = (page) => bulk(page).locator('button.primary');
const toast = (page) => page.locator('#toast');

test('Format button needs two selected notes and opens the bulk form with the scope line', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await load(page, projectOf(mixedCards()));
  const button = page.locator('#selection-tools [data-action=selection-format]');
  await pick(page, 'a', false);
  await expect(button).toBeHidden();
  await pick(page, 'b', true);
  await expect(button).toBeVisible();
  await pick(page, 'c', true);
  await pick(page, 'e', true);
  await button.click();
  await expect(bulk(page)).toBeVisible();
  await expect(bulk(page).locator('.bulk-format-scope')).toContainText('3');
  await expect(bulk(page).locator('.bulk-format-scope')).toContainText('1');
  // Unpinned a, c, e: backgrounds differ (c is green) -> Mixed with the first note's colour.
  await expect(rowOf(page, 'backgroundColor').locator('.bulk-format-mixed')).toHaveText('Mixed');
  await expect(rowOf(page, 'backgroundColor').locator('input')).toHaveValue('#fff2b0');
  // Border colour is unset on every note: concrete fallback, no Mixed badge.
  await expect(rowOf(page, 'borderColor').locator('.bulk-format-mixed')).toHaveCount(0);
  await expect(rowOf(page, 'fontFamily').locator('select')).toHaveValue('system');
  await expect(apply(page)).toBeDisabled();
  await expect(bulk(page).locator('.bulk-format-discard')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('Note Board: one Apply formats the unpinned notes, skips the pinned one, Undo and Redo are single steps, export keeps it', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await load(page, projectOf(mixedCards()));
  await select(page, ['a', 'b', 'c', 'd', 'e']);
  await openBulk(page);
  const before = await model(page);
  const steps = await depth(page);

  await rowOf(page, 'backgroundColor').locator('input').fill('#112233');
  await expect(rowOf(page, 'backgroundColor')).toHaveAttribute('data-changed', '');
  await expect(rowOf(page, 'backgroundColor').locator('.bulk-format-reset')).toBeVisible();
  await rowOf(page, 'borderColor').locator('input').fill('#445566');
  await rowOf(page, 'borderWidth').locator('input').fill('4');
  await rowOf(page, 'textColor').locator('input').fill('#aa0000');
  await rowOf(page, 'fontFamily').locator('select').selectOption('serif');
  await rowOf(page, 'fontSize.title').locator('input').fill('20');
  await expect(bulk(page).locator('.format-draft-status')).toHaveText(/unsaved/i);
  await expect(apply(page)).toBeEnabled();
  // Nothing is committed until Apply.
  expect(await depth(page)).toBe(steps);
  expect(await model(page)).toEqual(before);

  await apply(page).click();
  await expect(toast(page)).toHaveText('Formatted 4 notes, skipped 1 pinned.');
  await expect(toast(page)).toHaveAttribute('data-position', 'top');
  expect(await depth(page)).toBe(steps + 1);
  await expect(page.locator('.graph-card.selected')).toHaveCount(5);

  const after = await model(page);
  for (const id of ['a', 'c', 'd', 'e']) {
    const c = byId(after, id);
    expect(c.style.backgroundColor).toBe('#112233');
    expect(c.style.borderColor).toBe('#445566');
    expect(c.style.textColor).toBe('#AA0000');
    expect(c.extensions[APPEARANCE].borderWidth).toBe(4);
    expect(c.extensions[TYPOGRAPHY].title.fontSize).toBe(20);
    for (const field of ['title', 'summary', 'type'])
      expect(c.extensions[TYPOGRAPHY][field].fontFamily).toBe('serif');
  }
  // Transparent background is switched off by choosing a colour; the per-field colour follows.
  expect(byId(after, 'd').extensions[APPEARANCE].backgroundTransparent).toBe(false);
  expect(byId(after, 'c').extensions[TYPOGRAPHY].title.color).toBe('#AA0000');
  // Untouched properties stay: the summary size was never in the patch.
  expect(byId(after, 'a').extensions[TYPOGRAPHY].summary.fontSize).toBe(12);
  // The pinned note is skipped entirely.
  expect(byId(after, 'b')).toEqual(byId(before, 'b'));
  // Fit note is refitted for the new family/size in the active view only.
  expect(byId(after, 'c').size).not.toEqual(byId(before, 'c').size);
  expect(byId(after, 'a').size).toEqual(byId(before, 'a').size);

  // The panel shows the new values and no pending edits.
  await expect(rowOf(page, 'backgroundColor').locator('input')).toHaveValue('#112233');
  await expect(rowOf(page, 'backgroundColor').locator('.bulk-format-mixed')).toHaveCount(0);
  await expect(apply(page)).toBeDisabled();

  await page.locator('[data-action=undo]').first().click();
  expect(await model(page)).toEqual(before);
  expect(await depth(page)).toBe(steps);
  await page.locator('[data-action=redo]').first().click();
  expect(await model(page)).toEqual(after);

  const download = page.waitForEvent('download');
  await exportMenuAction(page, 'export');
  const exported = JSON.parse(await fs.readFile(await (await download).path(), 'utf8'));
  expect(byId(exported, 'a').style.backgroundColor).toBe('#112233');
  expect(byId(exported, 'a').extensions[APPEARANCE].borderWidth).toBe(4);
  expect(byId(exported, 'b').style.backgroundColor).toBe('#E3EFE8');
  expect(errors).toEqual([]);
});

test('a single reset removes the row from the patch and Discard drops all pending edits', async ({
  page,
}) => {
  await load(page, projectOf(mixedCards()));
  await select(page, ['a', 'e']);
  await openBulk(page);
  const before = await model(page);
  const steps = await depth(page);
  const bg = rowOf(page, 'backgroundColor');
  await bg.locator('input').fill('#102030');
  await rowOf(page, 'borderWidth').locator('input').fill('3');
  await bg.locator('.bulk-format-reset').click();
  await expect(bg).not.toHaveAttribute('data-changed', '');
  await expect(bg.locator('input')).toHaveValue('#fff2b0');
  await apply(page).click();
  await expect(toast(page)).toHaveText('Formatted 2 notes.');
  const after = await model(page);
  expect(byId(after, 'a').style.backgroundColor).toBe('#FFF2B0');
  expect(byId(after, 'a').extensions[APPEARANCE].borderWidth).toBe(3);
  expect(await depth(page)).toBe(steps + 1);

  await rowOf(page, 'borderWidth').locator('input').fill('6');
  await expect(bulk(page).locator('.bulk-format-discard')).toBeEnabled();
  await bulk(page).locator('.bulk-format-discard').click();
  await expect(rowOf(page, 'borderWidth').locator('input')).toHaveValue('3');
  await expect(apply(page)).toBeDisabled();
  expect(await depth(page)).toBe(steps + 1);
  expect(before).not.toEqual(after);
});

test('picking the values the notes already have leaves nothing to apply and commits nothing', async ({
  page,
}) => {
  await load(page, projectOf(mixedCards()));
  await select(page, ['a', 'e']);
  await openBulk(page);
  const before = await model(page);
  const steps = await depth(page);
  const input = rowOf(page, 'backgroundColor').locator('input');
  await input.fill('#000000');
  await input.fill('#fff2b0');
  await expect(rowOf(page, 'backgroundColor')).not.toHaveAttribute('data-changed', '');
  await expect(apply(page)).toBeDisabled();
  expect(await depth(page)).toBe(steps);
  expect(await model(page)).toEqual(before);
});

test('untouched default font sizes (14.5 title) do not block Apply', async ({ page }) => {
  const cards = ['a', 'e'].map((id, i) => ({
    ...note(id, 50 + i * 300, 50),
    extensions: {},
  }));
  await load(page, projectOf(cards));
  await select(page, ['a', 'e']);
  await openBulk(page);
  await rowOf(page, 'borderWidth').locator('input').fill('3');
  await expect(apply(page)).toBeEnabled();
  await apply(page).click();
  await expect(toast(page)).toHaveText('Formatted 2 notes.');
});

test('an invalid border width blocks Apply and names no commit', async ({ page }) => {
  await load(page, projectOf(mixedCards()));
  await select(page, ['a', 'e']);
  await openBulk(page);
  const steps = await depth(page);
  const width = rowOf(page, 'borderWidth').locator('input');
  await width.fill('99');
  await expect(width).toHaveAttribute('aria-invalid', 'true');
  await expect(apply(page)).toBeDisabled();
  await width.fill('2');
  await expect(width).not.toHaveAttribute('aria-invalid', 'true');
  await expect(apply(page)).toBeEnabled();
  expect(await depth(page)).toBe(steps);
});

test('a Fit note that cannot hold the new text cancels the whole Apply with a named error', async ({
  page,
}) => {
  const cards = mixedCards();
  byId({ cards }, 'c').title = 'Overflowing ' + 'very long title '.repeat(60);
  await load(page, projectOf(cards));
  await select(page, ['a', 'c']);
  await openBulk(page);
  const before = await model(page);
  const steps = await depth(page);
  await rowOf(page, 'backgroundColor').locator('input').fill('#102030');
  await rowOf(page, 'fontSize.title').locator('input').fill('72');
  await apply(page).click();
  const error = bulk(page).locator('p.bulk-format-error');
  await expect(error).toBeVisible();
  await expect(error).toContainText('Overflowing');
  expect(await depth(page)).toBe(steps);
  expect(await model(page)).toEqual(before);
  // Editing again clears the message and the pending edits survive.
  await rowOf(page, 'fontSize.title').locator('input').fill('9');
  await expect(error).toBeHidden();
  await expect(rowOf(page, 'backgroundColor')).toHaveAttribute('data-changed', '');
});

test('only pinned notes selected: the form explains it and every control is disabled', async ({
  page,
}) => {
  const cards = [
    note('a', 50, 50, {}, { [METADATA]: { pinned: true } }),
    note('b', 320, 50, {}, { [METADATA]: { pinned: true } }),
  ];
  await load(page, projectOf(cards));
  await select(page, ['a', 'b']);
  await openBulk(page);
  await expect(bulk(page).locator('.bulk-format-scope')).toContainText(/pinned/i);
  await expect(apply(page)).toBeDisabled();
  for (const input of await bulk(page).locator('input, select').all())
    await expect(input).toBeDisabled();
  // Nothing to format: no Mixed badges and no "Saved" status next to the disabled Apply.
  await expect(bulk(page).locator('.bulk-format-mixed')).toHaveCount(0);
  await expect(bulk(page).locator('.format-draft-status')).toHaveText('');
});

test('the scope line separates the heading from the pinned sentence', async ({ page }) => {
  await load(page, projectOf(mixedCards()));
  await select(page, ['a', 'b', 'c']);
  await openBulk(page);
  await expect(bulk(page).locator('.bulk-format-scope')).toContainText(/ · /);
});

test('a mixed number field shows the badge only, without a placeholder', async ({ page }) => {
  await load(page, projectOf(mixedCards()));
  await select(page, ['a', 'c', 'e']);
  await openBulk(page);
  const mixedInputs = bulk(page).locator(
    '.bulk-format-row:has(.bulk-format-mixed) input[type=number]',
  );
  for (const input of await mixedInputs.all())
    await expect(input).not.toHaveAttribute('placeholder');
});

test('Mind Map: Shift+marquee selection formats and refits only the Mind Map geometry', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cards = mixedCards();
  await load(page, projectOf(cards, branches(cards)));
  await switchView(page, 'mind');
  await page.locator('[data-action=fit]').click();
  await page.locator('.graph-card.selected').count();
  const boxes = await Promise.all(cards.map((c) => card(page, c.id).boundingBox()));
  const left = Math.min(...boxes.map((b) => b.x)) - 14;
  const top = Math.min(...boxes.map((b) => b.y)) - 14;
  const right = Math.max(...boxes.map((b) => b.x + b.width)) + 14;
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + 14;
  await page.keyboard.down('Shift');
  await page.mouse.move(right, bottom);
  await page.mouse.down();
  await page.mouse.move(left, top, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.locator('.graph-card.selected')).toHaveCount(5);
  await openBulk(page);
  const before = await model(page);
  const steps = await depth(page);
  await rowOf(page, 'backgroundColor').locator('input').fill('#0a0b0c');
  await rowOf(page, 'fontSize.title').locator('input').fill('30');
  await apply(page).click();
  await expect(toast(page)).toHaveText('Formatted 4 notes, skipped 1 pinned.');
  expect(await depth(page)).toBe(steps + 1);
  const after = await model(page);
  expect(byId(after, 'a').style.backgroundColor).toBe('#0A0B0C');
  expect(byId(after, 'b')).toEqual(byId(before, 'b'));
  const sizes = (p) => p.extensions['card-atlas:views'].mindMap.sizes;
  expect(sizes(after).c).not.toEqual(sizes(before).c);
  expect(byId(after, 'c').size).toEqual(byId(before, 'c').size);
  await page.locator('[data-action=undo]').first().click();
  expect(await model(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('quick colour on one note stays unchanged and resets transparency like the bulk path', async ({
  page,
}) => {
  await load(page, projectOf(mixedCards()));
  await pick(page, 'd', false);
  const quick = card(page, 'd').locator('.card-color-button');
  await quick.click();
  await page.locator('#card-color-popover [data-swatch="blue"]').click();
  const single = byId(await model(page), 'd');
  expect(single.style.backgroundColor).toBe('#E8F0FB');
  expect(single.extensions[APPEARANCE].backgroundTransparent).toBe(false);
  await select(page, ['a', 'e']);
  await openBulk(page);
  await rowOf(page, 'backgroundColor').locator('input').fill('#e8f0fb');
  await apply(page).click();
  await expect(toast(page)).toHaveText('Formatted 2 notes.');
  const after = await model(page);
  expect(byId(after, 'a').style.backgroundColor).toBe(single.style.backgroundColor);
  expect(byId(after, 'a').extensions?.[NODE]).toBeUndefined();
});
