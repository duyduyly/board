import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { locale, projectAction, theme } from './ui-driver.mjs';

// Timeline group status (E081): the footer chip of a group node opens the shared status menu with an
// Auto option; a manual status is stored on the group, Auto removes it.
const FIXTURE = new URL('./fixtures/timeline-group-style.json', import.meta.url);
const AUTO_GROUP = 'grp-dev';
const MANUAL_GROUP = 'grp-qa';
const MANUAL_MEMBERS = 4;

const node = (page, id) =>
  page.locator(`#timeline-view li.timeline-group-node[data-group-id="${id}"]`);
const chip = (page, id) => node(page, id).locator('button.timeline-status-chip');
const popover = (page) => page.locator('#card-status-popover');
const option = (page, value) => popover(page).locator(`[data-status="${value}"]`);
const filter = (page) => page.locator('#timeline-status-filter');
const storedStatus = (page, id) =>
  page.evaluate(async (groupId) => {
    const { store } = await import('/assets/js/app.js');
    const group = store.project.extensions['card-atlas:groups'].groups.find(
      (g) => g.id === groupId,
    );
    return group && 'status' in group ? group.status : null;
  }, id);
const undoDepth = (page) =>
  page.evaluate(async () => (await import('/assets/js/app.js')).store.undoStack.length);

async function openFixture(page, mutate) {
  const project = JSON.parse(await fs.readFile(FIXTURE, 'utf8'));
  if (mutate) mutate(project);
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'timeline-group-style.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page
    .locator('[data-choice=apply]')
    .click({ timeout: 2000 })
    .catch(() => {});
  await expect(page.locator('section#timeline-view')).toBeVisible();
  await expect(node(page, AUTO_GROUP)).toBeVisible();
  // The pointer rests where an earlier click was; park it so :hover cannot tint the options.
  await page.mouse.move(0, 0);
}

async function assign(page, id, value) {
  await chip(page, id).click();
  await expect(popover(page)).toBeVisible();
  await option(page, value).click();
  await expect(popover(page)).not.toBeVisible();
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 800 },
]) {
  test(`mouse: Auto first and checked; Done is stored, Undo returns to Auto, Redo again (${viewport.width}x${viewport.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openFixture(page);
    // Auto: soft derived chip that names its source; the li carries the derived status.
    await expect(chip(page, AUTO_GROUP)).toHaveClass(/is-derived/);
    await expect(chip(page, AUTO_GROUP)).toHaveAttribute('aria-label', /theo các note/);
    await expect(chip(page, AUTO_GROUP)).toHaveAttribute('aria-label', /Mới/);
    await expect(node(page, AUTO_GROUP)).toHaveAttribute('data-card-status', 'new');
    expect(await storedStatus(page, AUTO_GROUP)).toBeNull();

    await chip(page, AUTO_GROUP).click();
    await expect(popover(page)).toBeVisible();
    const options = popover(page).locator('[role=menuitemradio]');
    await expect(options).toHaveCount(6);
    await expect(options.first()).toHaveAttribute('data-status', 'auto');
    await expect(options.first()).toHaveAttribute('aria-checked', 'true');
    await expect(options.first()).toContainText('Tự động (theo note): Mới');
    await expect(options.first()).toBeFocused();
    await option(page, 'done').click();
    await expect(popover(page)).not.toBeVisible();

    await expect(chip(page, AUTO_GROUP)).not.toHaveClass(/is-derived/);
    await expect(chip(page, AUTO_GROUP)).toContainText('Xong');
    await expect(chip(page, AUTO_GROUP)).toHaveAttribute('aria-label', /đặt tay/);
    await expect(node(page, AUTO_GROUP)).toHaveAttribute('data-card-status', 'done');
    expect(await storedStatus(page, AUTO_GROUP)).toBe('done');

    // One Undo step returns to Auto and drops the stored key; Redo restores it.
    const depth = await undoDepth(page);
    await projectAction(page, 'undo');
    expect(await undoDepth(page)).toBe(depth - 1);
    await expect(chip(page, AUTO_GROUP)).toHaveClass(/is-derived/);
    await expect(node(page, AUTO_GROUP)).toHaveAttribute('data-card-status', 'new');
    expect(await storedStatus(page, AUTO_GROUP)).toBeNull();
    await projectAction(page, 'redo');
    await expect(chip(page, AUTO_GROUP)).not.toHaveClass(/is-derived/);
    expect(await storedStatus(page, AUTO_GROUP)).toBe('done');
    expect(errors).toEqual([]);
  });
}

test('choosing Auto on a manual group removes the stored key in one step', async ({ page }) => {
  await openFixture(page);
  await expect(chip(page, MANUAL_GROUP)).not.toHaveClass(/is-derived/);
  await expect(chip(page, MANUAL_GROUP)).toContainText('Bị chặn');
  await expect(node(page, MANUAL_GROUP)).toHaveAttribute('data-card-status', 'blocked');
  expect(await storedStatus(page, MANUAL_GROUP)).toBe('blocked');
  const depth = await undoDepth(page);
  await chip(page, MANUAL_GROUP).click();
  await expect(option(page, 'blocked')).toHaveAttribute('aria-checked', 'true');
  await expect(option(page, 'auto')).toHaveAttribute('aria-checked', 'false');
  await option(page, 'auto').click();
  await expect(chip(page, MANUAL_GROUP)).toHaveClass(/is-derived/);
  await expect(node(page, MANUAL_GROUP)).toHaveAttribute('data-card-status', 'new');
  expect(await storedStatus(page, MANUAL_GROUP)).toBeNull();
  const hasKey = await page.evaluate(async () => {
    const { store } = await import('/assets/js/app.js');
    const group = store.project.extensions['card-atlas:groups'].groups.find(
      (g) => g.id === 'grp-qa',
    );
    return 'status' in group;
  });
  expect(hasKey).toBe(false);
  expect(await undoDepth(page)).toBe(depth + 1);
  await projectAction(page, 'undo');
  expect(await storedStatus(page, MANUAL_GROUP)).toBe('blocked');
  await expect(chip(page, MANUAL_GROUP)).toContainText('Bị chặn');
});

test('keyboard: Enter opens the menu, Arrow moves, Enter applies and focus returns to the chip', async ({
  page,
}) => {
  await openFixture(page);
  await chip(page, AUTO_GROUP).focus();
  await expect(chip(page, AUTO_GROUP)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(popover(page)).toBeVisible();
  await expect(option(page, 'auto')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(option(page, 'new')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(option(page, 'in-progress')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(popover(page)).not.toBeVisible();
  expect(await storedStatus(page, AUTO_GROUP)).toBe('in-progress');
  await expect(chip(page, AUTO_GROUP)).toBeFocused();
  await expect(chip(page, AUTO_GROUP)).toContainText('Đang làm');
  // Space opens it again; ArrowUp from Auto wraps to the last menu item (the edit-list action).
  await page.keyboard.press('Space');
  await expect(option(page, 'in-progress')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(option(page, 'auto')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(popover(page).locator('button.card-status-edit')).toBeFocused();
  await expect(popover(page).locator('button.card-status-edit')).toContainText(
    'Sửa danh sách trạng thái',
  );
  await page.keyboard.press('Escape');
  await expect(popover(page)).not.toBeVisible();
  await expect(chip(page, AUTO_GROUP)).toBeFocused();
  expect(await storedStatus(page, AUTO_GROUP)).toBe('in-progress');
});

test('Escape, an outside click and re-choosing the current value change nothing', async ({
  page,
}) => {
  await openFixture(page);
  const depth = await undoDepth(page);
  await chip(page, AUTO_GROUP).click();
  await expect(popover(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popover(page)).not.toBeVisible();
  await expect(chip(page, AUTO_GROUP)).toBeFocused();

  await chip(page, AUTO_GROUP).click();
  await expect(popover(page)).toBeVisible();
  await page.mouse.click(5, 450);
  await expect(popover(page)).not.toBeVisible();

  await chip(page, AUTO_GROUP).click();
  await option(page, 'auto').click();
  await expect(popover(page)).not.toBeVisible();
  await chip(page, MANUAL_GROUP).click();
  await option(page, 'blocked').click();
  await expect(popover(page)).not.toBeVisible();

  expect(await storedStatus(page, AUTO_GROUP)).toBeNull();
  expect(await storedStatus(page, MANUAL_GROUP)).toBe('blocked');
  await expect(chip(page, AUTO_GROUP)).toHaveClass(/is-derived/);
  expect(await undoDepth(page)).toBe(depth);
});

test('a note status menu keeps five options and has no Auto', async ({ page }) => {
  await openFixture(page, (project) => {
    project.cards.push({
      id: 'free',
      title: 'Free note',
      summary: '',
      type: 'default',
      tags: [],
      content: '',
      position: { x: 0, y: 900 },
      size: { width: 260, height: 190 },
      style: { backgroundColor: '#FFF2B0', textColor: '#0F172A', borderColor: '#CBD5E1' },
      extensions: { 'card-atlas:schedule': { start: '2026-06-02' } },
    });
  });
  const noteChip = page.locator(
    'li.timeline-entry[data-card-id="free"] button.timeline-status-chip',
  );
  await noteChip.click();
  await expect(popover(page)).toBeVisible();
  await expect(popover(page).locator('[role=menuitemradio]')).toHaveCount(5);
  await expect(option(page, 'auto')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await chip(page, AUTO_GROUP).click();
  await expect(popover(page).locator('[role=menuitemradio]')).toHaveCount(6);
});

test('filter: a manual group shows under its status with every member; an Auto group keeps the member rule', async ({
  page,
}) => {
  await openFixture(page, (project) => {
    // One dev member is blocked on its own: the Auto group still matches on that member only.
    project.cards.find((c) => c.id === 'm1').extensions['card-atlas:status'] = {
      value: 'blocked',
    };
  });
  const members = (id) => node(page, id).locator('button.timeline-group-toggle');
  await filter(page).selectOption('blocked');
  await expect(node(page, MANUAL_GROUP)).toBeVisible();
  await expect(members(MANUAL_GROUP)).toContainText(String(MANUAL_MEMBERS));
  await expect(node(page, AUTO_GROUP)).toBeVisible();
  await expect(members(AUTO_GROUP)).toContainText('1');
  await expect(members(AUTO_GROUP)).not.toContainText('4');
  // Neither group has a Done note, and the manual one is Blocked, so Done lists neither.
  await filter(page).selectOption('done');
  await expect(node(page, MANUAL_GROUP)).toHaveCount(0);
  await expect(node(page, AUTO_GROUP)).toHaveCount(0);
  // Setting the manual group to Done moves it under Done with all of its members.
  await filter(page).selectOption('');
  await assign(page, MANUAL_GROUP, 'done');
  await filter(page).selectOption('done');
  await expect(node(page, MANUAL_GROUP)).toBeVisible();
  await expect(members(MANUAL_GROUP)).toContainText(String(MANUAL_MEMBERS));
  await filter(page).selectOption('blocked');
  await expect(node(page, MANUAL_GROUP)).toHaveCount(0);
});

for (const mode of ['light', 'dark']) {
  test(`labels follow the language and chips read in ${mode} (vi and en)`, async ({ page }) => {
    await openFixture(page);
    if (mode === 'dark') await theme(page);
    if (mode === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await chip(page, AUTO_GROUP).click();
    const labels = () => popover(page).locator('.card-status-option-label').allTextContents();
    expect(await labels()).toEqual([
      'Tự động (theo note): Mới',
      'Mới',
      'Đang làm',
      'Xong',
      'Bị chặn',
      'Đã hủy',
    ]);
    await page.keyboard.press('Escape');
    await locale(page, 'en');
    await expect(chip(page, AUTO_GROUP)).toHaveAttribute(
      'aria-label',
      'Change group status: New (from the notes)',
    );
    await expect(chip(page, MANUAL_GROUP)).toHaveAttribute(
      'aria-label',
      'Change group status: Blocked (set manually)',
    );
    await chip(page, AUTO_GROUP).click();
    expect(await labels()).toEqual([
      'Auto (from notes): New',
      'New',
      'In progress',
      'Done',
      'Blocked',
      'Cancelled',
    ]);
    // Chip text stays inside the card at the narrow width in both languages.
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1024, height: 800 });
    for (const id of [AUTO_GROUP, MANUAL_GROUP]) {
      const fits = await node(page, id).evaluate((li) => {
        const card = li.querySelector('.timeline-card').getBoundingClientRect();
        const box = li.querySelector('.timeline-status-chip').getBoundingClientRect();
        return box.left >= card.left && box.right <= card.right;
      });
      expect(fits, id).toBe(true);
    }
    await locale(page, 'vi');
  });
}
