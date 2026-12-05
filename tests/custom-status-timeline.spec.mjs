import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';

// Custom statuses (E082) on the Timeline and across projects: filter options follow the project list,
// Auto groups ignore custom ids, deleting a status reassigns groups, paste resets unknown statuses and
// the selection JSON carries the status list. Only visible controls are driven; the store is read only.
const FIXTURE = new URL('./fixtures/custom-statuses.json', import.meta.url);
const ORDER = ['new', 'review', 'in-progress', 'done', 'blocked', 'cancelled', 'qa-gate'];
const REVIEW_COLOR = 'violet';
const node = (page, id) =>
  page.locator(`#timeline-view li.timeline-group-node[data-group-id="${id}"]`);
const chip = (page, id) => node(page, id).locator('button.timeline-status-chip');
const popover = (page) => page.locator('#card-status-popover');
const filter = (page) => page.locator('#timeline-status-filter');
const modal = (page) => page.locator('#modal');
const choice = (page, name) => modal(page).locator(`[data-choice=${name}]`);

async function importJson(page, project, name = 'custom.json') {
  await page.locator('#file-input').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page
    .locator('[data-choice=apply]')
    .click({ timeout: 2000 })
    .catch(() => {});
}

async function openTimeline(page) {
  const project = JSON.parse(await fs.readFile(FIXTURE, 'utf8'));
  await page.goto('/');
  await importJson(page, project, 'custom-statuses.json');
  await expect(page.locator('section#timeline-view')).toBeVisible();
  await expect(node(page, 'grp-auto')).toBeVisible();
  await page.mouse.move(0, 0);
}

const optionValues = (page) =>
  filter(page)
    .locator('option')
    .evaluateAll((options) => options.map((option) => option.value));

const groupStatus = (page, id) =>
  page.evaluate(async (groupId) => {
    const { store } = await import('/assets/js/app.js');
    return store.project.extensions['card-atlas:groups'].groups.find((g) => g.id === groupId)
      .status;
  }, id);

const cardStatusOf = (page, id) =>
  page.evaluate(async (cardId) => {
    const { store } = await import('/assets/js/app.js');
    const card = store.project.cards.find((c) => c.id === cardId);
    return card.extensions?.['card-atlas:status']?.value ?? null;
  }, id);

async function openEditor(page, groupId) {
  await chip(page, groupId).click();
  await expect(popover(page)).toBeVisible();
  await popover(page).locator('.card-status-edit').click();
  await expect(modal(page)).toBeVisible();
  await expect(modal(page).locator('.status-editor-row')).toHaveCount(ORDER.length);
}

async function deleteReview(page, replacement) {
  await modal(page)
    .locator('.status-editor-row[data-status-id=review] .status-editor-delete')
    .click();
  // Review is in use, so a confirm dialog with a replacement select follows.
  await expect(page.locator('#status-delete-replacement')).toBeVisible();
  if (replacement) await page.locator('#status-delete-replacement').selectOption(replacement);
  await choice(page, 'confirm-delete').click();
  await expect(modal(page).locator('.status-editor-row[data-status-id=review]')).toHaveCount(0);
  await choice(page, 'save-statuses').click();
  await expect(modal(page)).not.toBeVisible();
}

test('Timeline filter lists the project statuses in order and resets to All when the status is deleted', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openTimeline(page);
  expect(await optionValues(page)).toEqual(['', ...ORDER]);
  await expect(filter(page).locator('option[value=review]')).toHaveText('Review');
  await expect(filter(page).locator('option[value=new]')).toHaveText('Mới');

  await filter(page).selectOption('review');
  await expect(node(page, 'grp-manual')).toBeVisible();
  await expect(node(page, 'grp-manual')).toHaveAttribute('data-status-color', REVIEW_COLOR);

  await openEditor(page, 'grp-manual');
  await deleteReview(page);

  await expect(filter(page)).toHaveValue('');
  expect(await optionValues(page)).toEqual(['', ...ORDER.filter((id) => id !== 'review')]);
  await expect(node(page, 'grp-auto')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Auto group status ignores custom ids and the menu ends with Edit status list', async ({
  page,
}) => {
  await openTimeline(page);
  // Done + custom is not "all done" -> new; in-progress + custom -> in-progress; only custom -> new.
  for (const [id, status] of [
    ['grp-auto', 'new'],
    ['grp-prog', 'in-progress'],
    ['grp-cust', 'new'],
  ]) {
    await expect(chip(page, id)).toHaveClass(/is-derived/);
    await expect(node(page, id)).toHaveAttribute('data-card-status', status);
    expect(await groupStatus(page, id)).toBeUndefined();
  }
  await expect(chip(page, 'grp-cust')).toContainText('Mới');
  await expect(chip(page, 'grp-prog')).toContainText('Đang làm');

  // The manual custom group shows the custom label with its colour.
  await expect(node(page, 'grp-manual')).toHaveAttribute('data-card-status', 'review');
  await expect(chip(page, 'grp-manual')).toContainText('Review');
  await expect(chip(page, 'grp-manual')).not.toHaveClass(/is-derived/);

  await chip(page, 'grp-auto').click();
  await expect(popover(page)).toBeVisible();
  const radios = popover(page).locator('[role=menuitemradio]');
  await expect(radios).toHaveCount(1 + ORDER.length);
  await expect(radios.first()).toHaveAttribute('data-status', 'auto');
  expect(await radios.evaluateAll((els) => els.slice(1).map((el) => el.dataset.status))).toEqual(
    ORDER,
  );
  const items = popover(page).locator('[role=menuitemradio], [role=menuitem]');
  const last = items.last();
  await expect(last).toHaveClass(/card-status-edit/);
  await expect(last).toHaveAttribute('role', 'menuitem');
  await expect(last).toContainText('Sửa danh sách trạng thái');
  await page.keyboard.press('Escape');
  await expect(popover(page)).not.toBeVisible();
});

test('deleting a custom status moves a manual group using it to the chosen replacement', async ({
  page,
}) => {
  await openTimeline(page);
  expect(await groupStatus(page, 'grp-manual')).toBe('review');
  expect(await cardStatusOf(page, 'a2')).toBe('review');
  const depth = await page.evaluate(
    async () => (await import('/assets/js/app.js')).store.undoStack.length,
  );
  await openEditor(page, 'grp-manual');
  await deleteReview(page, 'done');

  expect(await groupStatus(page, 'grp-manual')).toBe('done');
  expect(await cardStatusOf(page, 'a2')).toBe('done');
  await expect(node(page, 'grp-manual')).toHaveAttribute('data-card-status', 'done');
  await expect(chip(page, 'grp-manual')).toContainText('Xong');
  // The whole edit (list + reassignments) is one Undo step.
  expect(
    await page.evaluate(async () => (await import('/assets/js/app.js')).store.undoStack.length),
  ).toBe(depth + 1);
});

const CANVAS_PROJECT = (withStatuses) => ({
  version: '1.0',
  metadata: { title: withStatuses ? 'Has review' : 'No review' },
  cards: [
    {
      id: 'x',
      title: 'X note',
      content: '',
      position: { x: 0, y: 0 },
      ...(withStatuses && { extensions: { 'card-atlas:status': { value: 'review' } } }),
    },
    { id: 'y', title: 'Y note', content: '', position: { x: 320, y: 0 } },
  ],
  relations: [],
  ...(withStatuses && {
    extensions: {
      'card-atlas:statuses': {
        items: [
          { id: 'new', color: 'blue' },
          { id: 'review', label: 'Review', color: REVIEW_COLOR },
        ],
      },
    },
  }),
});

test('pasting a note with a custom status into a project without it resets it to New and says so', async ({
  page,
}) => {
  await page.goto('/');
  await importJson(page, CANVAS_PROJECT(true), 'has-review.json');
  await page.locator('[data-action=fit]').click();
  await expect(page.locator('.graph-card')).toHaveCount(2);
  await page.locator('.graph-card[data-id=x]').click();
  await page.keyboard.press('Control+c');
  await expect(page.locator('#toast')).toContainText('Đã sao chép 1 note');

  await importJson(page, CANVAS_PROJECT(false), 'no-review.json');
  // Importing over an edited project asks before replacing it.
  await page
    .locator('[data-choice=replace]')
    .click({ timeout: 2000 })
    .catch(() => {});
  await page.locator('[data-action=fit]').click();
  await expect(page.locator('.graph-card')).toHaveCount(2);
  await page.locator('.graph-card[data-id=y]').click();
  await page.keyboard.press('Control+v');
  await expect(page.locator('.graph-card')).toHaveCount(3);

  const pasted = await page.evaluate(async () => {
    const { store } = await import('/assets/js/app.js');
    const card = store.project.cards.find((c) => c.title === 'X note');
    return {
      status: card.extensions?.['card-atlas:status']?.value ?? null,
      list: store.project.extensions?.['card-atlas:statuses'] ?? null,
    };
  });
  expect(pasted).toEqual({ status: null, list: null });
  // One toast carries both the pasted count and the reset notice, so the user can read it.
  await expect(page.locator('#toast')).toBeVisible();
  await expect(page.locator('#toast')).toContainText('Đã thêm 1 bản sao');
  await expect(page.locator('#toast')).toContainText(/không có trong project này nên đã về "Mới"/);
});

test('selection JSON export includes the project status list', async ({ page }) => {
  await page.goto('/');
  await importJson(page, CANVAS_PROJECT(true), 'has-review.json');
  await page.locator('[data-action=fit]').click();
  await expect(page.locator('.graph-card')).toHaveCount(2);
  const x = await page.locator('.graph-card[data-id=x]').boundingBox();
  const y = await page.locator('.graph-card[data-id=y]').boundingBox();
  await page.keyboard.down('Shift');
  await page.mouse.move(y.x + y.width + 10, y.y + y.height + 10);
  await page.mouse.down();
  await page.mouse.move(x.x - 10, x.y - 10, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.locator('.graph-card.selected')).toHaveCount(2);

  await page.locator('#selection-json > summary').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-action=selection-download-json]').click(),
  ]);
  const exported = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
  expect(exported.extensions['card-atlas:statuses'].items).toEqual([
    { id: 'new', color: 'blue' },
    { id: 'review', label: 'Review', color: REVIEW_COLOR },
  ]);
  expect(exported.cards.find((c) => c.id === 'x').extensions['card-atlas:status'].value).toBe(
    'review',
  );
});
