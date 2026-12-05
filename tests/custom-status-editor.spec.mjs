import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { exportMenuAction, locale, openSearch, theme } from './ui-driver.mjs';

const CARD = 'card-user-service';
const BUILTIN_IDS = ['new', 'in-progress', 'done', 'blocked', 'cancelled'];
const VI = ['Mới', 'Đang làm', 'Xong', 'Bị chặn', 'Đã hủy'];

const card = (page, id = CARD) => page.locator('.graph-card[data-id=' + id + ']');
const chip = (page, id = CARD) => card(page, id).locator('.card-status-chip');
const popover = (page) => page.locator('#card-status-popover');
const modal = (page) => page.locator('#modal');
const editor = (page) => modal(page).locator('.status-editor');
const row = (page, id) => editor(page).locator(`.status-editor-row[data-status-id="${id}"]`);
const rows = (page) => editor(page).locator('.status-editor-row');
const nameInput = (page, id) => row(page, id).locator('.status-editor-name');
const choice = (page, name) => modal(page).locator(`[data-choice=${name}]`);
const menuLabels = (page) => popover(page).locator('.card-status-option-label').allTextContents();

async function start(page) {
  await page.goto('/?examples=all');
  await page.locator('[data-template=architecture]').click();
}
async function openEditor(page, id = CARD) {
  await chip(page, id).click();
  await expect(popover(page)).toBeVisible();
  await popover(page).locator('.card-status-edit').click();
  await expect(popover(page)).not.toBeVisible();
  await expect(editor(page)).toBeVisible();
}
async function save(page) {
  await choice(page, 'save-statuses').click();
  await expect(modal(page)).not.toBeVisible();
}
async function assign(page, value, id = CARD) {
  await chip(page, id).click();
  await popover(page).locator(`[data-status="${value}"]`).click();
  await expect(popover(page)).not.toBeVisible();
}
const stored = (page) =>
  page.evaluate(
    async () =>
      (await import('/assets/js/app.js')).store.project.extensions?.['card-atlas:statuses'] ?? null,
  );
const undoDepth = (page) =>
  page.evaluate(async () => (await import('/assets/js/app.js')).store.undoStack.length);
const otherCardId = (page) =>
  page.evaluate(
    async (skip) =>
      (await import('/assets/js/app.js')).store.project.cards.find((c) => c.id !== skip).id,
    CARD,
  );
const expectStatus = (page, value, id = CARD) =>
  expect(card(page, id)).toHaveAttribute('data-card-status', value);
// Resolve a colour token the way the product paints it, so the check follows both themes.
const tokenColours = (page, key) =>
  page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.style.cssText = `background:var(--status-${name}-bg);color:var(--status-${name}-ink)`;
    document.body.append(probe);
    const style = window.getComputedStyle(probe);
    const result = [style.backgroundColor, style.color];
    probe.remove();
    return result;
  }, key);
const paintedColours = (locator) =>
  locator.evaluate((node) => {
    const style = window.getComputedStyle(node);
    return [style.backgroundColor, style.color];
  });
// Opens the row's swatch grid and picks `key` with the mouse.
async function pickColor(page, rowLocator, key) {
  await rowLocator.locator('.status-editor-color').click();
  await rowLocator.locator(`.status-editor-swatch[data-status-color=${key}]`).click();
  await expect(rowLocator.locator('.status-editor-swatches')).toHaveCount(0);
}
// Adds a custom status named `name` and returns its id.
async function addStatus(page, name, colorKey) {
  const before = await rows(page).count();
  await editor(page).locator('.status-editor-add').click();
  await expect(rows(page)).toHaveCount(before + 1);
  const input = rows(page).last().locator('.status-editor-name');
  await expect(input).toBeFocused();
  await input.fill(name);
  if (colorKey) await pickColor(page, rows(page).last(), colorKey);
  return rows(page).last().getAttribute('data-status-id');
}
async function exportJSON(page) {
  const download = page.waitForEvent('download');
  await exportMenuAction(page, 'export');
  return JSON.parse(await fs.readFile(await (await download).path(), 'utf8'));
}
async function importJSON(page, json) {
  await page.locator('#file-input').setInputFiles({
    name: 'project.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(json)),
  });
}

test('the chip menu ends with the edit item that opens the editor with the five built-ins', async ({
  page,
}) => {
  await start(page);
  await chip(page).click();
  const items = popover(page).locator('button');
  await expect(items.last()).toHaveClass(/card-status-edit/);
  await expect(items.last()).toHaveAttribute('role', 'menuitem');
  await expect(items.last()).toContainText('Sửa danh sách trạng thái…');
  await items.last().click();
  await expect(editor(page)).toBeVisible();
  await expect(modal(page)).toHaveAttribute('aria-label', 'Danh sách trạng thái');
  await expect(rows(page)).toHaveCount(5);
  await expect(rows(page).nth(0).locator('.status-editor-name')).toHaveValue(VI[0]);
  for (let i = 0; i < 5; i += 1)
    await expect(rows(page).nth(i).locator('.status-editor-name')).toHaveValue(VI[i]);
  expect(await rows(page).evaluateAll((r) => r.map((x) => x.dataset.statusId))).toEqual(
    BUILTIN_IDS,
  );
  // Nothing changed yet, so Save is unavailable.
  await expect(choice(page, 'save-statuses')).toBeDisabled();
});

test('renaming a built-in updates chip, menu, card list and search; locale keeps it renamed', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  await assign(page, 'in-progress');
  await openEditor(page);
  await nameInput(page, 'in-progress').fill('Đang review');
  await save(page);
  await expect(page.locator('#toast')).toContainText('Đã lưu danh sách trạng thái');
  await expect(chip(page)).toContainText('Đang review');
  expect((await stored(page)).items.find((i) => i.id === 'in-progress').label).toBe('Đang review');

  await chip(page).click();
  expect(await menuLabels(page)).toEqual(['Mới', 'Đang review', 'Xong', 'Bị chặn', 'Đã hủy']);
  await page.keyboard.press('Escape');

  await openSearch(page);
  const listRow = page.locator('.card-row[data-card-id=' + CARD + ']');
  await expect(listRow.locator('.card-row-status')).toHaveText('Đang review');
  await page.locator('#search').fill('review');
  await expect(listRow).toBeVisible();
  await page.locator('#search').fill('');
  await page.keyboard.press('Escape');

  await locale(page, 'en');
  await chip(page).click();
  // The renamed label stays; the untouched built-ins translate.
  expect(await menuLabels(page)).toEqual(['New', 'Đang review', 'Done', 'Blocked', 'Cancelled']);
  expect(errors).toEqual([]);
});

test('adding a status with a colour shows a live preview and paints chip and menu', async ({
  page,
}) => {
  await start(page);
  await openEditor(page);
  const id = await addStatus(page, 'Review', 'violet');
  await expect(row(page, id).locator('.status-editor-color')).toHaveText('Review');
  await expect(row(page, id).locator('.status-editor-color')).toHaveAttribute(
    'data-status-color',
    'violet',
  );
  const violet = await tokenColours(page, 'violet');
  await expect
    .poll(() => paintedColours(row(page, id).locator('.status-editor-color')))
    .toEqual(violet);
  await save(page);

  expect((await stored(page)).items.at(-1)).toEqual({ id, label: 'Review', color: 'violet' });
  await assign(page, id);
  await expectStatus(page, id);
  await expect(card(page)).toHaveAttribute('data-status-color', 'violet');
  await expect(chip(page)).toContainText('Review');
  await chip(page).click();
  await expect(popover(page).locator(`[data-status="${id}"]`)).toHaveAttribute(
    'data-status-color',
    'violet',
  );
});

test('reordering in the editor reorders the chip menu', async ({ page }) => {
  await start(page);
  await openEditor(page);
  await row(page, 'done').locator('.status-editor-up').click();
  await expect(rows(page).nth(1)).toHaveAttribute('data-status-id', 'done');
  // The first row cannot move up, the last cannot move down.
  await expect(rows(page).first().locator('.status-editor-up')).toBeDisabled();
  await expect(rows(page).last().locator('.status-editor-down')).toBeDisabled();
  await save(page);
  await chip(page).click();
  expect(await menuLabels(page)).toEqual(['Mới', 'Xong', 'Đang làm', 'Bị chặn', 'Đã hủy']);
});

test('deleting a used status confirms with counts, moves notes, one Undo restores, Redo repeats', async ({
  page,
}) => {
  await start(page);
  const other = await otherCardId(page);
  await assign(page, 'blocked');
  await assign(page, 'blocked', other);

  await openEditor(page);
  await row(page, 'blocked').locator('.status-editor-delete').click();
  await expect(modal(page)).toHaveAttribute('aria-label', 'Xóa trạng thái Bị chặn?');
  await expect(modal(page).locator('.status-editor-confirm')).toContainText('2 note');
  await modal(page).locator('#status-delete-replacement').selectOption('done');
  await choice(page, 'confirm-delete').click();
  // Back in the editor with the row gone; nothing is committed until Save.
  await expect(editor(page)).toBeVisible();
  await expect(row(page, 'blocked')).toHaveCount(0);
  await expectStatus(page, 'blocked');

  const depth = await undoDepth(page);
  await save(page);
  expect(await undoDepth(page)).toBe(depth + 1);
  await expect(page.locator('#toast')).toContainText('2 mục đã chuyển');
  await expectStatus(page, 'done');
  await expectStatus(page, 'done', other);
  expect((await stored(page)).items.map((i) => i.id)).toEqual([
    'new',
    'in-progress',
    'done',
    'cancelled',
  ]);

  await page.keyboard.press('Control+z');
  await expectStatus(page, 'blocked');
  await expectStatus(page, 'blocked', other);
  expect(await stored(page)).toBeNull();
  expect(await undoDepth(page)).toBe(depth);

  await page.keyboard.press('Control+Shift+z');
  await expectStatus(page, 'done');
  await expectStatus(page, 'done', other);
  expect((await stored(page)).items).toHaveLength(4);
});

test('cancelling the delete confirmation keeps the row; an unused status deletes without asking', async ({
  page,
}) => {
  await start(page);
  await assign(page, 'blocked');
  await openEditor(page);
  await row(page, 'blocked').locator('.status-editor-delete').click();
  await choice(page, 'cancel').click();
  await expect(editor(page)).toBeVisible();
  await expect(row(page, 'blocked')).toHaveCount(1);

  // No note uses "cancelled": it goes straight away, still in the editor.
  await row(page, 'cancelled').locator('.status-editor-delete').click();
  await expect(editor(page)).toBeVisible();
  await expect(modal(page).locator('.status-editor-confirm')).toHaveCount(0);
  await expect(row(page, 'cancelled')).toHaveCount(0);
  await save(page);
  expect((await stored(page)).items.map((i) => i.id)).toEqual([
    'new',
    'in-progress',
    'done',
    'blocked',
  ]);
  await expectStatus(page, 'blocked');
});

test('the default New status cannot be deleted and says why', async ({ page }) => {
  await start(page);
  await openEditor(page);
  const del = row(page, 'new').locator('.status-editor-delete');
  await expect(del).toHaveAttribute('aria-disabled', 'true');
  await expect(del).toHaveAttribute('title', 'Trạng thái mặc định, không thể xóa.');
  // aria-disabled keeps the control focusable, so the keyboard reaches the explanation.
  await del.focus();
  await page.keyboard.press('Enter');
  // The reason shows inside the dialog (a toast would render under the modal).
  await expect(modal(page).locator('.status-editor-error')).toBeVisible();
  await expect(modal(page).locator('.status-editor-error')).toContainText(
    'Trạng thái mặc định, không thể xóa.',
  );
  await expect(row(page, 'new').locator('.status-editor-usage')).toContainText('Mặc định');
  await expect(row(page, 'new')).toHaveCount(1);
  await expect(rows(page)).toHaveCount(5);
  // Other rows keep an enabled delete control.
  await expect(row(page, 'done').locator('.status-editor-delete')).not.toHaveAttribute(
    'aria-disabled',
    'true',
  );
});

test('dirty Cancel and Escape ask first; keep editing keeps the draft; Discard commits nothing', async ({
  page,
}) => {
  await start(page);
  await openEditor(page);
  const depth = await undoDepth(page);
  await nameInput(page, 'done').fill('Hoàn tất');

  await choice(page, 'cancel').click();
  await expect(modal(page)).toHaveAttribute('aria-label', 'Giữ các chỉnh sửa?');
  await choice(page, 'cancel').click();
  await expect(editor(page)).toBeVisible();
  await expect(nameInput(page, 'done')).toHaveValue('Hoàn tất');

  await page.keyboard.press('Escape');
  await expect(modal(page)).toHaveAttribute('aria-label', 'Giữ các chỉnh sửa?');
  await choice(page, 'cancel').click();
  await expect(nameInput(page, 'done')).toHaveValue('Hoàn tất');

  await choice(page, 'cancel').click();
  await choice(page, 'discard').click();
  await expect(modal(page)).not.toBeVisible();
  expect(await stored(page)).toBeNull();
  expect(await undoDepth(page)).toBe(depth);
  await expect(chip(page)).toBeFocused();

  // A clean editor closes at once, with no guard.
  await openEditor(page);
  await page.keyboard.press('Escape');
  await expect(modal(page)).not.toBeVisible();
});

test('empty and duplicate names block Save and announce the problem', async ({ page }) => {
  await start(page);
  await openEditor(page);
  const alert = editor(page).locator('[role=alert]');
  const saveButton = choice(page, 'save-statuses');

  await nameInput(page, 'in-progress').fill('');
  await expect(saveButton).toBeDisabled();
  await expect(alert).toContainText('Hãy nhập tên cho trạng thái 2.');
  await expect(nameInput(page, 'in-progress')).toHaveAttribute('aria-invalid', 'true');

  await nameInput(page, 'in-progress').fill('Mới');
  await expect(saveButton).toBeDisabled();
  await expect(alert).toContainText('Tên "Mới" đã được dùng cho trạng thái khác.');
  await expect(nameInput(page, 'in-progress')).toHaveAttribute('aria-invalid', 'true');

  await nameInput(page, 'in-progress').fill('Đang làm tiếp');
  await expect(saveButton).toBeEnabled();
  await expect(alert).toHaveText('');
  await expect(nameInput(page, 'in-progress')).not.toHaveAttribute('aria-invalid', 'true');
});

test('the list is limited to 12 statuses', async ({ page }) => {
  await start(page);
  await openEditor(page);
  const add = editor(page).locator('.status-editor-add');
  for (let n = 5; n < 12; n += 1) {
    await expect(add).toBeEnabled();
    await add.click();
    await expect(rows(page)).toHaveCount(n + 1);
  }
  await expect(add).toBeDisabled();
  await expect(editor(page)).toContainText('Tối đa 12 trạng thái.');
  await expect(rows(page)).toHaveCount(12);
  // Removing one reopens the slot.
  await rows(page).last().locator('.status-editor-delete').click();
  await expect(rows(page)).toHaveCount(11);
  await expect(add).toBeEnabled();
});

test('export carries the extension and re-import restores the same list and statuses', async ({
  page,
}) => {
  await start(page);
  await openEditor(page);
  const id = await addStatus(page, 'Review', 'teal');
  await nameInput(page, 'done').fill('Hoàn tất');
  await save(page);
  await assign(page, id);

  const exported = await exportJSON(page);
  const extension = exported.extensions['card-atlas:statuses'];
  expect(extension.items).toHaveLength(6);
  expect(extension.items.at(-1)).toEqual({ id, label: 'Review', color: 'teal' });
  expect(exported.cards.find((c) => c.id === CARD).extensions['card-atlas:status']).toEqual({
    value: id,
  });
  const before = await stored(page);

  await page.reload();
  await importJSON(page, exported);
  await page.locator('[data-choice=apply]').click();
  await expectStatus(page, id);
  await expect(chip(page)).toContainText('Review');
  expect(await stored(page)).toEqual(before);
  expect((await exportJSON(page)).extensions['card-atlas:statuses']).toEqual(extension);
});

test('importing a note whose status is not in the list is rejected with the status message', async ({
  page,
}) => {
  await start(page);
  const exported = await exportJSON(page);
  const target = exported.cards.find((c) => c.id === CARD);
  target.extensions = { ...target.extensions, 'card-atlas:status': { value: 'ghost' } };

  await page.reload();
  await importJSON(page, exported);
  await expect(modal(page)).toContainText('Trạng thái không có trong danh sách trạng thái');
  await expect(page.locator('[data-choice=apply]')).toBeDisabled();
});

for (const mode of ['light', 'dark']) {
  test(`editor previews use the status tokens in the ${mode} theme`, async ({ page }) => {
    await start(page);
    if (mode === 'dark') await theme(page);
    await expect(page.locator('html')).toHaveAttribute(
      'data-theme',
      mode === 'dark' ? 'dark' : /^(light)?$/,
    );
    await openEditor(page);
    const colours = {};
    for (const [id, key] of [
      ['new', 'blue'],
      ['done', 'green'],
      ['blocked', 'red'],
    ]) {
      colours[key] = await paintedColours(row(page, id).locator('.status-editor-color'));
      expect(colours[key]).toEqual(await tokenColours(page, key));
    }
    const id = await addStatus(page, 'Review', 'indigo');
    // Buttons ease their colour, so wait for the transition to land.
    const expected = await tokenColours(page, 'indigo');
    await expect
      .poll(() => paintedColours(row(page, id).locator('.status-editor-color')))
      .toEqual(expected);
    // Fill, border and ink all stay readable: text never matches its own fill.
    for (const [bg, ink] of Object.values(colours)) expect(ink).not.toBe(bg);
    await expect(nameInput(page, id)).toBeVisible();
  });
}

test('keyboard only: menu → editor → rename → Enter saves and focus returns to the chip', async ({
  page,
}) => {
  await start(page);
  await page.mouse.move(0, 0);
  await chip(page).focus();
  await page.keyboard.press('Enter');
  await expect(popover(page)).toBeVisible();
  await page.keyboard.press('End');
  await expect(popover(page).locator('.card-status-edit')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(editor(page)).toBeVisible();
  await expect(nameInput(page, 'new')).toBeFocused();

  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Khởi tạo');
  // Tab order inside a row: colour chip → name → up → down → delete, then the next row.
  await page.keyboard.press('Shift+Tab');
  await expect(row(page, 'new').locator('.status-editor-color')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(row(page, 'new').locator('.status-editor-swatch[aria-checked=true]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(
    row(page, 'new').locator('.status-editor-swatch[data-status-color=amber]'),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(row(page, 'new').locator('.status-editor-swatches')).toHaveCount(0);
  await expect(row(page, 'new').locator('.status-editor-color')).toBeFocused();
  await expect(row(page, 'new').locator('.status-editor-color')).toHaveAttribute(
    'data-status-color',
    'amber',
  );
  await page.keyboard.press('Tab');
  await expect(nameInput(page, 'new')).toBeFocused();
  // Move up is disabled on the first row, so Tab from the name reaches Move down.
  await page.keyboard.press('Tab');
  await expect(row(page, 'new').locator('.status-editor-down')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(nameInput(page, 'new')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(modal(page)).not.toBeVisible();
  await expect(chip(page)).toBeFocused();
  await expect(chip(page)).toContainText('Khởi tạo');
  await expect(card(page)).toHaveAttribute('data-status-color', 'amber');
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
]) {
  test(`editor has no horizontal overflow at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await start(page);
    await openEditor(page);
    for (let n = 5; n < 12; n += 1) await editor(page).locator('.status-editor-add').click();
    await nameInput(page, 'new').fill('Một tên trạng thái khá dài để thử độ rộng 1234567');
    const fit = await page.evaluate(() => {
      const dlg = document.querySelector('#modal').getBoundingClientRect();
      const body = document.querySelector('#modal .modal-body');
      const list = document.querySelector('.status-editor');
      const doc = document.documentElement;
      return {
        page: doc.scrollWidth <= doc.clientWidth,
        dialogInside: dlg.left >= 0 && dlg.right <= window.innerWidth,
        body: body.scrollWidth <= body.clientWidth,
        list: list.scrollWidth <= list.clientWidth,
      };
    });
    expect(fit).toEqual({ page: true, dialogInside: true, body: true, list: true });
    await expect(choice(page, 'save-statuses')).toBeVisible();
    await expect(choice(page, 'cancel')).toBeInViewport();
  });
}

test('the colour control is a swatch grid that shows colour, marks the choice and closes on Escape', async ({
  page,
}) => {
  await start(page);
  await openEditor(page);
  const target = row(page, 'in-progress');
  const trigger = target.locator('.status-editor-color');
  await expect(trigger).toHaveAttribute('aria-haspopup', 'true');
  await expect(trigger).toHaveAttribute('title', 'Hổ phách');
  expect((await paintedColours(trigger))[0]).toBe((await tokenColours(page, 'amber'))[0]);

  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const group = target.locator('.status-editor-swatches');
  await expect(group).toHaveAttribute('role', 'radiogroup');
  const swatches = group.locator('[role=radio]');
  await expect(swatches).toHaveCount(10);
  for (const key of ['blue', 'green', 'indigo'])
    expect((await paintedColours(group.locator(`[data-status-color=${key}]`)))[0]).toBe(
      (await tokenColours(page, key))[0],
    );
  // The checked swatch carries a mark and a name, not colour alone.
  const checked = group.locator('[aria-checked=true]');
  await expect(checked).toHaveCount(1);
  await expect(checked).toHaveAttribute('data-status-color', 'amber');
  await expect(checked).toHaveAttribute('aria-label', 'Hổ phách');
  expect(await checked.evaluate((n) => window.getComputedStyle(n, '::after').content)).toContain(
    '✓',
  );
  // Only one grid at a time, and it stays inside the dialog.
  await row(page, 'done').locator('.status-editor-color').click();
  await expect(editor(page).locator('.status-editor-swatches')).toHaveCount(1);
  const inside = await editor(page)
    .locator('.status-editor-swatches')
    .evaluate((n) => {
      const box = n.getBoundingClientRect();
      const dlg = document.querySelector('#modal').getBoundingClientRect();
      return box.left >= dlg.left && box.right <= dlg.right;
    });
  expect(inside).toBe(true);

  // Escape closes the grid only: focus returns to the swatch button and the editor stays open.
  await page.keyboard.press('Escape');
  await expect(editor(page).locator('.status-editor-swatches')).toHaveCount(0);
  await expect(row(page, 'done').locator('.status-editor-color')).toBeFocused();
  await expect(editor(page)).toBeVisible();
});

test('rows keep preview, name, colour, arrows and delete on one line with usage beneath', async ({
  page,
}) => {
  await start(page);
  await assign(page, 'blocked');
  await openEditor(page);
  const geometry = await rows(page).evaluateAll((list) =>
    list.map((li) => {
      const box = (sel) => li.querySelector(sel).getBoundingClientRect();
      const del = box('.status-editor-delete');
      const usage = li.querySelector('.status-editor-usage');
      return {
        top: [
          '.status-editor-color',
          '.status-editor-name',
          '.status-editor-color',
          '.status-editor-up',
          '.status-editor-down',
        ].map((sel) => Math.round(box(sel).top - del.top) <= 12),
        delRight: Math.round(del.right),
        usageBelow: usage.textContent ? usage.getBoundingClientRect().top >= del.bottom - 1 : true,
      };
    }),
  );
  for (const g of geometry) {
    expect(g.top.every(Boolean)).toBe(true);
    expect(g.usageBelow).toBe(true);
  }
  expect(new Set(geometry.map((g) => g.delRight)).size).toBe(1);
});

test('adding three statuses in a row never raises a duplicate-name error', async ({ page }) => {
  await start(page);
  await openEditor(page);
  const add = editor(page).locator('.status-editor-add');
  for (let n = 0; n < 3; n += 1) await add.click();
  await expect(rows(page)).toHaveCount(8);
  const names = await rows(page)
    .locator('.status-editor-name')
    .evaluateAll((l) => l.map((i) => i.value));
  expect(new Set(names.map((x) => x.toLowerCase())).size).toBe(8);
  await expect(editor(page).locator('[role=alert]')).toHaveText('');
  await expect(choice(page, 'save-statuses')).toBeEnabled();
});

test('cancelling the draft guard gives focus back to the control that had it', async ({ page }) => {
  await start(page);
  await openEditor(page);
  await nameInput(page, 'done').fill('Hoàn tất');
  await row(page, 'done').locator('.status-editor-down').focus();
  await choice(page, 'cancel').click();
  await expect(modal(page)).toHaveAttribute('aria-label', 'Giữ các chỉnh sửa?');
  await choice(page, 'cancel').click();
  await expect(editor(page)).toBeVisible();
  await expect(row(page, 'done').locator('.status-editor-down')).toBeFocused();
});
