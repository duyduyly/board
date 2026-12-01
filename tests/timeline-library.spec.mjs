import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { locale, projectAction, theme } from './ui-driver.mjs';

const FIXTURE = JSON.parse(
  fs.readFileSync(new URL('./fixtures/timeline-boards-project.json', import.meta.url), 'utf8'),
);
const TIMELINE_GROUP = '[data-palette-kind=timeline-group]';
const GROUPS_FIXTURE = JSON.parse(
  fs.readFileSync(new URL('./fixtures/timeline-groups.json', import.meta.url), 'utf8'),
);
const BOARD_ONLY = {
  vi: 'Nhóm Timeline chỉ tạo được trên board dự án',
  en: 'Timeline groups are created on the project board',
};

const timelineView = (page) => page.locator('#timeline-view');
const entries = (page) => page.locator('#timeline-view li.timeline-entry');
const groupNodes = (page) =>
  page.locator('#timeline-view .timeline-group-node, #timeline-view .timeline-group-row');
const addNoteButton = (page) => page.locator('#timeline-view [data-timeline-action=add-note]');
const addGroupButton = (page) => page.locator('#timeline-view [data-timeline-action=add-group]');
const NOTE_ITEMS = '[data-palette-kind]:not([data-palette-kind=timeline-group])';
const project = (page) =>
  page.evaluate(async () => (await import('/assets/js/app.js')).store.project);
const localToday = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};
const newCards = (state) =>
  state.cards.filter((card) => !FIXTURE.cards.some((c) => c.id === card.id));
const groups = (state) => state.extensions?.['card-atlas:groups']?.groups ?? [];
const newGroups = (state) => groups(state).filter((g) => g.id !== 'group-b');
const nodeBoardButton = (page) =>
  page.locator('#timeline-view li.timeline-entry[data-card-id="node-a"] button.timeline-board');

async function openFixture(page, fixture = FIXTURE) {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'timeline-boards.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await page
    .locator('[data-choice=apply]')
    .click({ timeout: 2000 })
    .catch(() => {});
  await expect(timelineView(page)).toBeVisible();
  await expect(entries(page).first()).toBeVisible();
}

async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('Timeline note library', () => {
  test('clicking Note adds a scheduled note at the end, selected and focused, one Undo removes it', async ({
    page,
  }) => {
    await openFixture(page);
    await expect(page.locator('#shape-library')).toBeVisible();
    const before = await entries(page).count();
    await page.locator('[data-palette-kind=card]').click();
    await expect(entries(page)).toHaveCount(before + 1);
    const [added] = newCards(await project(page));
    expect(added.extensions['card-atlas:schedule'].start).toBe(localToday());
    const last = entries(page).last();
    await expect(last).toHaveAttribute('data-card-id', added.id);
    await expect(last.locator('[data-timeline-field="title"]')).toBeFocused();
    await projectAction(page, 'undo');
    await expect(entries(page)).toHaveCount(before);
    expect(newCards(await project(page))).toHaveLength(0);
  });

  test('dragging a kind onto the Timeline adds at the end and ignores the drop point', async ({
    page,
  }) => {
    await openFixture(page);
    const before = await entries(page).count();
    const region = page.locator('#canvas-region');
    const box = await region.boundingBox();
    await page
      .locator('[data-palette-kind=text]')
      .dragTo(region, { targetPosition: { x: box.width * 0.2, y: box.height * 0.3 } });
    await expect(entries(page)).toHaveCount(before + 1);
    const [added] = newCards(await project(page));
    expect(added.extensions['card-atlas:schedule'].start).toBe(localToday());
    await expect(entries(page).last()).toHaveAttribute('data-card-id', added.id);
    await projectAction(page, 'undo');
    await expect(entries(page)).toHaveCount(before);
  });

  test('Timeline group creates a new node with its first note, the board switches to group mode, Undo twice', async ({
    page,
  }) => {
    await openFixture(page);
    const before = await entries(page).count();
    // Legacy mode: per-note entries, "Add note" in the toolbar, note items free.
    await expect(addNoteButton(page)).toBeVisible();
    await expect(addGroupButton(page)).toBeHidden();
    await expect(page.locator('[data-palette-kind=card]')).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await page.locator(TIMELINE_GROUP).click();
    const title = page.getByLabel('Tên nhóm');
    await expect(title).toBeVisible();
    await expect(title).toHaveValue('Nhóm mới');
    let state = await project(page);
    expect(newGroups(state)).toHaveLength(1);
    const [added] = newCards(state);
    expect(newGroups(state)[0].cardIds).toEqual([added.id]);
    expect(added.extensions['card-atlas:schedule'].start).toBe(localToday());

    await title.fill('Sprint 7');
    await page.locator('textarea[name=group-description]').fill('Release prep');
    await page.locator('[data-choice=save-group]').click();
    // The group is the only node; the earlier notes are loose (no chips) and stay as plain note cards.
    await expect(groupNodes(page)).toHaveCount(1);
    const node = groupNodes(page).first();
    await expect(node.locator('.timeline-group-title')).toHaveText('Sprint 7');
    await expect(node.locator('.timeline-group-summary')).toHaveText('Release prep');
    await expect(node.locator('.timeline-date.is-derived .timeline-date-source')).toHaveText(
      'từ các note',
    );
    await expect(node.locator('.timeline-group-toggle')).toContainText('1 note');
    // The count opens the node's notes on Note Board; the new note is its only member.
    await expect(node.locator('.timeline-group-toggle')).not.toHaveAttribute('aria-expanded', /.*/);
    await expect(node.locator('li.timeline-member')).toHaveCount(0);
    await expect(page.locator('#timeline-view li.timeline-entry[data-card-id]')).toHaveCount(
      before,
    );
    // Group mode: the toolbar offers "Thêm nhóm"; note items stay available.
    await expect(addGroupButton(page)).toBeVisible();
    await expect(addGroupButton(page)).toHaveText('Thêm nhóm');
    await expect(addNoteButton(page)).toBeHidden();
    await expect(page.locator('[data-palette-kind=card]')).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );

    // The first Undo reverts the rename only; the second removes note and group.
    await projectAction(page, 'undo');
    state = await project(page);
    expect(newGroups(state)).toHaveLength(1);
    expect(newGroups(state)[0].title).toBe('Nhóm mới');
    await projectAction(page, 'undo');
    state = await project(page);
    expect(newGroups(state)).toHaveLength(0);
    expect(newCards(state)).toHaveLength(0);
    await expect(entries(page)).toHaveCount(before);
    await expect(groupNodes(page)).toHaveCount(0);
    await expect(addNoteButton(page)).toBeVisible();
    await expect(addGroupButton(page)).toBeHidden();
  });

  test('in group mode a note item adds one loose note under Other, Add group makes a node, Undo removes each', async ({
    page,
  }) => {
    await openFixture(page, GROUPS_FIXTURE);
    await expect(groupNodes(page).first()).toBeVisible();
    const nodesBefore = await groupNodes(page).count();
    const cardsBefore = (await project(page)).cards.length;
    const groupsBefore = groups(await project(page)).length;

    // Note kinds and shapes are not locked in group mode.
    for (const item of await page.locator(NOTE_ITEMS).all())
      await expect(item).not.toHaveAttribute('aria-disabled', 'true');
    await page.locator('[data-palette-kind=card]').click();
    let state = await project(page);
    expect(state.cards).toHaveLength(cardsBefore + 1);
    expect(groups(state)).toHaveLength(groupsBefore);
    const added = state.cards.at(-1);
    expect(added.extensions['card-atlas:schedule'].start).toBe(localToday());
    // The new note is a loose card (counted under chip Other), not a group node.
    const loose = page.locator(`#timeline-view li.timeline-entry[data-card-id="${added.id}"]`);
    await expect(loose).toBeVisible();
    await expect(groupNodes(page)).toHaveCount(nodesBefore);
    await projectAction(page, 'undo');
    expect((await project(page)).cards).toHaveLength(cardsBefore);
    await expect(loose).toHaveCount(0);

    // The toolbar replaces "Thêm note" with "Thêm nhóm"; one click creates note and group at once.
    await expect(addNoteButton(page)).toBeHidden();
    await expect(addGroupButton(page)).toBeVisible();
    await expect(addGroupButton(page)).toHaveText('Thêm nhóm');
    await addGroupButton(page).click();
    const title = page.getByLabel('Tên nhóm');
    await expect(title).toBeFocused();
    await page.keyboard.type('Sprint 9');
    await page.locator('[data-choice=save-group]').click();
    await expect(groupNodes(page)).toHaveCount(nodesBefore + 1);
    await expect(groupNodes(page).filter({ hasText: 'Sprint 9' })).toHaveCount(1);
    state = await project(page);
    expect(state.cards).toHaveLength(cardsBefore + 1);
    expect(groups(state)).toHaveLength(groupsBefore + 1);

    // Rename is one step, creation is another.
    await projectAction(page, 'undo');
    await projectAction(page, 'undo');
    state = await project(page);
    expect(state.cards).toHaveLength(cardsBefore);
    expect(groups(state)).toHaveLength(groupsBefore);
    await expect(groupNodes(page)).toHaveCount(nodesBefore);
  });

  test('the Add group toolbar button follows the locale and note items stay free in both views', async ({
    page,
  }) => {
    await openFixture(page, GROUPS_FIXTURE);
    await locale(page, 'en');
    await expect(addGroupButton(page)).toHaveText('Add group');
    await expect(addGroupButton(page)).toHaveAttribute('title', /Create a new group/);
    const note = page.locator('[data-palette-kind=card]');
    await expect(note).not.toHaveAttribute('aria-disabled', 'true');
    await page.locator('[data-map-view="card"]').click();
    await expect(note).not.toHaveAttribute('aria-disabled', 'true');
    await page.locator('[data-map-view="timeline"]').click();
    await expect(note).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('typing right after creating a Timeline group replaces the default name', async ({
    page,
  }) => {
    await openFixture(page);
    await page.locator(TIMELINE_GROUP).click();
    const title = page.getByLabel('Tên nhóm');
    await expect(title).toBeFocused();
    await page.keyboard.type('Sprint 8');
    await expect(title).toHaveValue('Sprint 8');
  });

  test('cancelling the new group editor keeps the group and shows the Undo toast', async ({
    page,
  }) => {
    await openFixture(page);
    await page.locator(TIMELINE_GROUP).click();
    await expect(page.getByLabel('Tên nhóm')).toBeVisible();
    await page.locator('[data-choice=cancel]').click();
    await expect(page.locator('#toast')).toContainText('Đã tạo nhóm và note. Bấm Hoàn tác để bỏ.');
    expect(newGroups(await project(page))).toHaveLength(1);
    await projectAction(page, 'undo');
    expect(newGroups(await project(page))).toHaveLength(0);
  });

  test('the shapes section is hidden on Timeline and back on Note Board', async ({ page }) => {
    await openFixture(page);
    await expect(page.locator('#shape-library .shape-palette')).toBeHidden();
    await expect(page.locator('[data-palette-kind=card]')).toBeVisible();
    await page.locator('[data-map-view="card"]').click();
    await expect(page.locator('#shape-library .shape-palette')).toBeVisible();
  });

  test('Timeline group on Note Board draws a group frame', async ({ page }) => {
    await openFixture(page);
    await page.locator('[data-map-view="card"]').click();
    await expect(timelineView(page)).toBeHidden();
    await expect(page.locator('.group-frame')).toHaveCount(0);
    await page.locator(TIMELINE_GROUP).click();
    await expect(page.getByLabel('Tên nhóm')).toBeVisible();
    await page.locator('[data-choice=save-group]').click();
    await expect(page.locator('.group-frame')).toHaveCount(1);
    expect(newGroups(await project(page))).toHaveLength(1);
  });

  test('inside a node board the item is locked, explains why and creates nothing', async ({
    page,
  }) => {
    await openFixture(page);
    await nodeBoardButton(page).click();
    await expect(page.locator('#board-scope')).toBeVisible();
    const item = page.locator(TIMELINE_GROUP);
    await expect(item).toHaveAttribute('aria-disabled', 'true');
    await expect(item).toHaveAttribute('title', new RegExp(`^${BOARD_ONLY.vi}`));
    const cardsBefore = (await project(page)).cards.length;
    // aria-disabled (not disabled) stays clickable for users; Playwright needs force.
    await item.click({ force: true });
    await expect(page.locator('#toast')).toBeVisible();
    await expect(page.locator('#toast')).toContainText(BOARD_ONLY.vi);
    const after = await project(page);
    expect(after.cards.length).toBe(cardsBefore);
    expect(newGroups(after)).toHaveLength(0);
    await expect(page.getByLabel('Tên nhóm')).toHaveCount(0);
    await expect(page.locator('[data-palette-kind=card]')).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  test('the library is disabled while Detail is open and in View all', async ({ page }) => {
    await openFixture(page);
    await page.locator('[data-timeline-action=overview]').click();
    await expect(page.locator('#board-scope')).toBeVisible();
    await expect(page.locator('[data-palette-kind=card]')).toBeDisabled();
    await expect(page.locator(TIMELINE_GROUP)).toBeDisabled();
    await page.locator('[data-map-view="timeline"]').click();
    await expect(timelineView(page)).toBeVisible();
    await expect(page.locator('[data-palette-kind=card]')).toBeEnabled();

    await entries(page).first().locator('[data-timeline-action=open]').click();
    await expect(page.locator('#detail-panel')).toBeVisible();
    await expect(page.locator('[data-palette-kind=card]')).toBeDisabled();
    await expect(page.locator(TIMELINE_GROUP)).toBeDisabled();
    const count = (await project(page)).cards.length;
    await page.locator('#detail-panel [data-action=close]').click();
    await expect(page.locator('#detail-panel')).toBeHidden();
    expect((await project(page)).cards.length).toBe(count);
    await expect(page.locator(TIMELINE_GROUP)).toBeEnabled();
  });

  test('labels follow the locale; both themes and two widths keep the library inside the page', async ({
    page,
  }) => {
    await openFixture(page);
    const item = page.locator(TIMELINE_GROUP);
    await expect(item).toContainText('Nhóm Timeline');
    await locale(page, 'en');
    await expect(item).toContainText('Timeline group');
    await expect(item).toHaveAttribute('title', /Creates a new node with its first note/);
    for (const mode of ['light', 'dark']) {
      const current = await page.evaluate(() => document.documentElement.dataset.theme || 'light');
      if (current !== mode) await theme(page);
      for (const width of [1440, 1000]) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoHorizontalOverflow(page);
        await expect(item).toBeVisible();
        const box = await item.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await nodeBoardButton(page).click();
    // aria-disabled (not disabled) stays clickable for users; Playwright needs force.
    await item.click({ force: true });
    await expect(page.locator('#toast')).toContainText(BOARD_ONLY.en);
  });
});
