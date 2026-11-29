import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { locale, projectAction, theme } from './ui-driver.mjs';

const FIXTURE = JSON.parse(
  fs.readFileSync(new URL('./fixtures/timeline-boards-project.json', import.meta.url), 'utf8'),
);
const TIMELINE_GROUP = '[data-palette-kind=timeline-group]';
const BOARD_ONLY = {
  vi: 'Nhóm Timeline chỉ tạo được trên board dự án',
  en: 'Timeline groups are created on the project board',
};

const timelineView = (page) => page.locator('#timeline-view');
const entries = (page) => page.locator('#timeline-view li.timeline-entry');
const chip = (page, title) =>
  page.locator('button.timeline-group-chip', { hasText: title }).first();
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

async function openFixture(page) {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'timeline-boards.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(FIXTURE)),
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

  test('Timeline group makes a note in a new group, opens the editor, chip and description follow, Undo twice', async ({
    page,
  }) => {
    await openFixture(page);
    const before = await entries(page).count();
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
    await expect(entries(page)).toHaveCount(before + 1);
    await expect(chip(page, 'Sprint 7')).toBeVisible();
    await chip(page, 'Sprint 7').click();
    await expect(chip(page, 'Sprint 7')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#timeline-group-description')).toHaveText('Release prep');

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
    await expect(item).toHaveAttribute('title', /Creates a note in a new group/);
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
