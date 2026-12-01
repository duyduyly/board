import { test, expect } from '@playwright/test';
import { locale } from './ui-driver.mjs';

// Timeline group mode (E077), user-level scenarios that timeline-group-highlight.spec.mjs does not
// cover: building the "At Home -> 01. Bedroom -> group" plan through visible controls, derived
// dates, the unscheduled group row, the status filter, "N note" -> Note Board -> node board,
// View all and vi/en.
const GROUPS = 'card-atlas:groups';
const BEDROOM = 'g-bedroom';
const KITCHEN = 'g-kitchen';
const SPARE = 'g-spare';

const card = (id, title, x, y, extensions) => ({
  id,
  title,
  content: '',
  position: { x, y },
  ...(extensions ? { extensions } : {}),
});
const schedule = (start, end) => ({ 'card-atlas:schedule': end ? { start, end } : { start } });
const withStatus = (extensions, value) => ({ ...extensions, 'card-atlas:status': { value } });
const relation = (id, source, target) => ({
  id,
  source,
  target,
  label: '',
  description: '',
  type: 'default',
  style: { color: '#64748b', line: 'solid', arrow: 'end' },
});

/** At Home -> 01. Bedroom / 02. Kitchen; v1 owns a node board; one group (Bedroom) without a link. */
function planProject({ groups } = {}) {
  return {
    version: '1.0',
    metadata: { title: 'At Home' },
    cards: [
      card('H', 'At Home', 0, 0),
      card('b1', '01. Bedroom', 400, 0),
      card('c1', '02. Kitchen', 800, 0),
      card('v1', 'bed', 0, 500, withStatus(schedule('2026-05-12'), 'done')),
      card('v2', 'pillow', 400, 500, schedule('2026-05-14', '2026-05-16')),
      card('k1', 'pan', 800, 500, withStatus(schedule('2026-06-02'), 'done')),
      card('k2', 'fork', 1200, 500),
      {
        ...card('bed-detail', 'bed detail', 0, 900, { 'card-atlas:owner': { nodeId: 'v1' } }),
      },
    ],
    relations: [relation('r1', 'H', 'b1'), relation('r2', 'H', 'c1')],
    extensions: {
      'card-atlas:timeline': { version: 1 },
      [GROUPS]: {
        groups: groups ?? [{ id: BEDROOM, title: 'Bedroom Vocabulary', cardIds: ['v1', 'v2'] }],
      },
    },
  };
}

const timelineView = (page) => page.locator('section#timeline-view');
const chips = (page) => page.locator('.timeline-groups button.timeline-group-chip');
const noteChip = (page, id) =>
  page.locator(`button.timeline-group-chip[data-timeline-chip="${id}"]`);
const otherChip = (page) =>
  page.locator('button.timeline-group-chip[data-timeline-group-kind=other]');
const node = (page, id) => page.locator(`#timeline-view [data-group-id="${id}"]`);
const nodeIds = (page) =>
  page
    .locator('#timeline-view [data-group-id]')
    .evaluateAll((els) => els.map((el) => el.dataset.groupId));
const loose = (page, id) => page.locator(`#timeline-view [data-card-id="${id}"]`);
const frame = (page, id) => page.locator(`.group-frame[data-group-id="${id}"]`);
const groupIdByTitle = async (page, title) =>
  (await state(page)).extensions[GROUPS].groups.find((g) => g.title === title).id;
const filter = (page) => page.locator('#timeline-status-filter');
const scope = (page) => page.locator('#board-scope');
const selectedIds = (page) =>
  page.locator('.graph-card.selected').evaluateAll((els) => els.map((el) => el.dataset.id).sort());
const state = (page) =>
  page.evaluate(async () => structuredClone((await import('/assets/js/app.js')).store.project));

async function open(page, project = planProject()) {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'plan.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page
    .locator('[data-choice=apply]')
    .click({ timeout: 2000 })
    .catch(() => {});
  await expect(timelineView(page)).toBeVisible();
  await expect(page.locator('#timeline-view li.timeline-entry').first()).toBeVisible();
  const unscheduled = page.locator('details.timeline-unscheduled');
  if (await unscheduled.count())
    if (!(await unscheduled.evaluate((el) => el.open)))
      await unscheduled.locator('summary').click();
}

async function showNoteBoard(page) {
  await page.locator('[data-map-view=card]').click();
  await expect(page.locator('[data-map-view=card]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-action=fit]').click();
}

async function showTimeline(page) {
  await page.locator('[data-map-view=timeline]').click();
  await expect(timelineView(page)).toBeVisible();
}

/** Keyboard route of the connector: Enter on the note's connector, then Enter on the frame handle. */
async function linkNoteIntoGroup(page, cardId, groupId) {
  await page.locator(`.graph-card[data-id=${cardId}] .connector`).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#connect-hint')).toBeVisible();
  await frame(page, groupId).locator('.group-frame-handle').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#connect-hint')).toBeHidden();
}

test('end to end: group the bedroom words, link 01. Bedroom, add a kitchen group and link 02', async ({
  page,
}) => {
  await open(page);
  // One group => one node. Nothing links into it yet, so there is no note chip row and At Home,
  // the two lessons and the other notes all show as loose cards.
  expect(await nodeIds(page)).toEqual([BEDROOM]);
  await expect(page.locator('.timeline-groups')).toBeHidden();
  for (const id of ['H', 'b1', 'c1', 'k1', 'k2']) await expect(loose(page, id), id).toBeVisible();
  await expect(loose(page, 'v1')).toHaveCount(0);

  // Draw 01. Bedroom -> group on Note Board.
  await showNoteBoard(page);
  await linkNoteIntoGroup(page, 'b1', BEDROOM);
  await showTimeline(page);
  // Exactly one node, chip "01. Bedroom"; At Home, 01. Bedroom and 02. Kitchen are structure now.
  expect(await nodeIds(page)).toEqual([BEDROOM]);
  await expect(chips(page)).toHaveCount(3);
  await expect(noteChip(page, 'b1').locator('.timeline-group-name')).toHaveText('01. Bedroom');
  await expect(noteChip(page, 'b1').locator('.timeline-group-count')).toHaveText('1');
  for (const id of ['H', 'b1', 'c1']) await expect(loose(page, id), id).toHaveCount(0);
  await expect(page.locator('#timeline-view').getByText('At Home')).toHaveCount(0);
  for (const id of ['k1', 'k2']) await expect(loose(page, id), id).toBeVisible();
  await expect(otherChip(page).locator('.timeline-group-count')).toHaveText('2');

  // A second group through the toolbar; its editor opens at once.
  await page.locator('.timeline-add-group').click();
  await page.getByLabel('Tên nhóm').fill('Kitchen Vocabulary');
  await page.locator('[data-choice=save-group]').click();
  await expect(timelineView(page)).toBeVisible();
  expect(await nodeIds(page)).toHaveLength(2);
  await expect(page.locator('.timeline-count')).toHaveText('2 nhóm và 2 note trên Timeline');

  // Add pan to it from Note Board, then link 02. Kitchen into it.
  await showNoteBoard(page);
  await page.locator('.graph-card[data-id=k1]').click();
  await page.locator('[data-action=group-add]').click();
  await page.locator('.group-picker-option').filter({ hasText: 'Kitchen Vocabulary' }).click();
  const kitchenId = await groupIdByTitle(page, 'Kitchen Vocabulary');
  await linkNoteIntoGroup(page, 'c1', kitchenId);
  await showTimeline(page);
  await expect(chips(page)).toHaveCount(3 + 1);
  await expect(noteChip(page, 'c1').locator('.timeline-group-name')).toHaveText('02. Kitchen');
  await expect(noteChip(page, 'c1').locator('.timeline-group-count')).toHaveText('1');
  await expect(noteChip(page, 'b1').locator('.timeline-group-count')).toHaveText('1');
  // Every group is linked now; only the fork note is still Other.
  await expect(otherChip(page).locator('.timeline-group-count')).toHaveText('1');
  await expect(loose(page, 'k1')).toHaveCount(0);
  await expect(loose(page, 'k2')).toBeVisible();
  await noteChip(page, 'c1').click();
  await expect(node(page, BEDROOM)).toHaveClass(/is-dimmed/);
  await expect(node(page, kitchenId)).not.toHaveClass(/is-dimmed/);
  await expect(loose(page, 'k2')).toHaveClass(/is-dimmed/);
});

test('the node date range is derived from its notes; a group without dates is an unscheduled row', async ({
  page,
}) => {
  await open(
    page,
    planProject({
      groups: [
        { id: BEDROOM, title: 'Bedroom Vocabulary', cardIds: ['v1', 'v2'] },
        { id: SPARE, title: 'Spare words', cardIds: ['k2'] },
      ],
    }),
  );
  const date = node(page, BEDROOM).locator('.timeline-date.is-derived');
  // Earliest start (v1, 12 May) to latest end (v2, 16 May); read-only text, not a button.
  await expect(date).toContainText('12');
  await expect(date).toContainText('16');
  await expect(date).toContainText('từ các note');
  expect(await date.evaluate((el) => el.tagName)).toBe('SPAN');
  // Same size and weight as a note card date (loose note k1 is dated), with the tag kept smaller.
  const size = (locator) =>
    locator.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return [style.fontSize, style.fontWeight];
    });
  expect(await size(date)).toEqual(await size(loose(page, 'k1').locator('button.timeline-date')));
  const tag = await date
    .locator('.timeline-date-source')
    .evaluate((el) => window.getComputedStyle(el).fontSize);
  expect(parseFloat(tag)).toBeLessThan(parseFloat((await size(date))[0]));
  await expect(node(page, BEDROOM).locator('button.timeline-date')).toHaveCount(0);
  await expect(node(page, BEDROOM).locator('.timeline-status-chip.is-derived')).toHaveText(
    /mới|New/i,
  );

  const row = node(page, SPARE);
  await expect(row).toHaveClass(/timeline-group-row/);
  await expect(page.locator('details.timeline-unscheduled')).toContainText('Spare words');
  await expect(row.locator('button.timeline-group-toggle')).toContainText('1 note');

  // The row's count opens its note on Note Board as well.
  await row.locator('button.timeline-group-toggle').click();
  await expect(page.locator('[data-map-view=card]')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => selectedIds(page)).toEqual(['k2']);
});

test('the status filter keeps groups with a matching note and ignores chip counts', async ({
  page,
}) => {
  await open(
    page,
    planProject({
      groups: [
        {
          id: BEDROOM,
          title: 'Bedroom Vocabulary',
          cardIds: ['v1', 'v2'],
          links: [{ id: 'l-b1', source: 'b1' }],
        },
        { id: KITCHEN, title: 'Kitchen Vocabulary', cardIds: ['k1'] },
        { id: SPARE, title: 'Spare words', cardIds: ['k2'] },
      ],
    }),
  );
  await expect(page.locator('.timeline-count')).toHaveText('3 nhóm trên Timeline');
  await expect(page.locator('.timeline-count')).toHaveAttribute('title', '3 nhóm trên Timeline');
  const chipCount = noteChip(page, 'b1').locator('.timeline-group-count');
  await expect(chipCount).toHaveText('1');

  // v1 and k1 are done: Bedroom (one done note) and Kitchen stay, the group of k2 goes.
  await filter(page).selectOption('done');
  await expect(node(page, BEDROOM)).toBeVisible();
  await expect(node(page, KITCHEN)).toBeVisible();
  await expect(node(page, SPARE)).toHaveCount(0);
  await expect(chipCount).toHaveText('1');

  // v2 and k2 are New: Kitchen goes, Bedroom and the unscheduled row of k2 stay.
  await filter(page).selectOption('new');
  await expect(node(page, BEDROOM)).toBeVisible();
  await expect(node(page, KITCHEN)).toHaveCount(0);
  await expect(node(page, SPARE)).toBeVisible();

  // Nothing is in progress: the empty state offers the way out.
  await filter(page).selectOption('in-progress');
  await expect(page.locator('#timeline-view [data-group-id]')).toHaveCount(0);
  await expect(timelineView(page)).toContainText('Không có note nào khớp bộ lọc.');
  await page.locator('[data-timeline-action=clear-filter]').first().click();
  await expect(node(page, KITCHEN)).toBeVisible();
  await expect(filter(page)).toHaveValue('');
});

test('"N note" opens the members on Note Board, where a member node board is reachable', async ({
  page,
}) => {
  await open(page);
  const toggle = node(page, BEDROOM).locator('button.timeline-group-toggle');
  await expect(toggle).toContainText('2 note');
  await toggle.click();
  await expect(timelineView(page)).toBeHidden();
  await expect.poll(() => selectedIds(page)).toEqual(['v1', 'v2']);
  // The Timeline button is gone; the focus stays on a visible control, not the body.
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
  await expect(page.locator(':focus')).toBeVisible();
  for (const id of ['v1', 'v2'])
    await expect(page.locator(`.graph-card[data-id="${id}"]`), id).toBeInViewport();

  // The node board of bed (E067) is not on the Timeline card of the group, but on the note itself.
  const badge = page.locator('.graph-card[data-id=v1] .card-board-badge');
  await expect(badge).toBeVisible();
  await badge.click();
  await expect(scope(page)).toBeVisible();
  await expect(scope(page).locator('.board-scope-title')).toHaveText('bed');
  await expect(page.locator('.graph-card')).toHaveCount(1);
  await scope(page).locator('button[data-scope-action=timeline]').click();
  await expect(timelineView(page)).toBeVisible();
  await expect(node(page, BEDROOM)).toBeVisible();
});

test('View all still lists every note in group mode and returns to the group nodes', async ({
  page,
}) => {
  await open(page);
  await page.locator('.timeline-overview[data-timeline-action=overview]').click();
  await expect(page.locator('#canvas-region')).toHaveClass(/board-overview/);
  // Structural notes (At Home, 01. Bedroom, 02. Kitchen) are hidden on the Timeline only.
  await expect(page.locator('.graph-card')).toHaveCount(8);
  await expect(page.locator('.graph-card[data-id=H]')).toBeVisible();
  await expect(scope(page).locator('.board-scope-count')).toContainText('8 note');
  await scope(page).locator('button[data-scope-action=timeline]').click();
  await expect(timelineView(page)).toBeVisible();
  await expect(node(page, BEDROOM)).toBeVisible();
  await expect(page.locator('.timeline-add-group')).toBeVisible();
});

test('group nodes switch between Vietnamese and English without losing user text', async ({
  page,
}) => {
  await open(
    page,
    planProject({
      groups: [
        {
          id: BEDROOM,
          title: 'Bedroom Vocabulary',
          cardIds: ['v1', 'v2'],
          links: [{ id: 'l-b1', source: 'b1' }],
        },
        { id: SPARE, title: 'Spare words', cardIds: ['k2'] },
      ],
    }),
  );
  await expect(page.locator('.timeline-add-group')).toHaveText(/Thêm nhóm/);
  await expect(node(page, BEDROOM).locator('.timeline-date-source')).toHaveText('từ các note');
  await expect(node(page, BEDROOM).locator('button.timeline-group-toggle')).toContainText('2 note');
  await locale(page, 'en');
  await expect(page.locator('.timeline-add-group')).toHaveText(/Add group/);
  await expect(node(page, BEDROOM).locator('.timeline-date-source')).toHaveText('from notes');
  await expect(node(page, BEDROOM).locator('button.timeline-group-toggle')).toContainText(
    '2 notes',
  );
  await expect(page.locator('.timeline-count')).toHaveText(/^Groups: 2/);
  await expect(otherChip(page)).toContainText('Other');
  await expect(node(page, BEDROOM).locator('button.timeline-group-title')).toHaveText(
    'Bedroom Vocabulary',
  );
  await expect(noteChip(page, 'b1').locator('.timeline-group-name')).toHaveText('01. Bedroom');
  await expect(node(page, BEDROOM).locator('button.timeline-remove')).toHaveAttribute(
    'aria-label',
    'Ungroup Bedroom Vocabulary',
  );
});

test('the "group removed" toast goes away when Undo brings the group back', async ({ page }) => {
  await open(page);
  await node(page, BEDROOM).locator('button.timeline-remove').click();
  await page.locator('[data-choice=remove]').click();
  await expect(node(page, BEDROOM)).toHaveCount(0);
  await expect(page.locator('#toast')).toBeVisible();
  await page.locator('[data-action=undo]').click();
  await expect(node(page, BEDROOM)).toBeVisible();
  await expect(page.locator('#toast')).toBeHidden();
});
