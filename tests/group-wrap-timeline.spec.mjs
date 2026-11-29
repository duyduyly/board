import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { projectAction, view } from './ui-driver.mjs';

const FIXTURE = new URL('./fixtures/timeline-groups.json', import.meta.url);
const DEV = 'grp-dev';
const QA = 'grp-qa';
// Every note of grp-dev (with nested grp-dev-test) and grp-qa; u2 joins grp-dev through a group link.
const DEV_NOTES = ['G1', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6'];
const QA_NOTES = ['G2', 't1', 't2', 't3'];
const LIT = [...DEV_NOTES, 'u2', ...QA_NOTES];
const ALL_IDS = [...LIT, 'R', 'u1'];
const TIMELINE_SENTENCE = 'Trên Timeline, nhóm cha sẽ là một chip';

const chips = (page) => page.locator('.timeline-groups button.timeline-group-chip');
const groupChip = (page, id) =>
  page.locator(`button.timeline-group-chip[data-timeline-group="${id}"]`);
const chipNames = (page) => page.locator('.timeline-group-chip .timeline-group-name');
const frame = (page, id) => page.locator(`.group-frame[data-group-id="${id}"]`);
const card = (page, id) => page.locator(`.graph-card[data-id="${id}"]`);
const wrapButton = (page) => page.locator('[data-action=group-create]');
const row = (page, id) =>
  page.locator(
    `#timeline-view li.timeline-entry[data-card-id="${id}"], #timeline-view details.timeline-unscheduled li[data-card-id="${id}"]`,
  );

// The fixture stacks every note at 0,0; spread them so each can be clicked: Development and its
// nested group on the left, QA on the right, the loose notes below.
const GRID_COLUMNS = 4;
const GRID_STEP = { x: 320, y: 260 };
const GRID_ORDER = [...DEV_NOTES, 'u2', ...QA_NOTES];
const LOOSE_ROW = 5;
function spreadNotes(project) {
  for (const card of project.cards) {
    const slot = GRID_ORDER.indexOf(card.id);
    const column = slot < 0 ? ['R', 'u1'].indexOf(card.id) : slot % GRID_COLUMNS;
    const line = slot < 0 ? LOOSE_ROW : Math.floor(slot / GRID_COLUMNS);
    card.position = { x: column * GRID_STEP.x, y: line * GRID_STEP.y };
  }
}

async function openFixture(page) {
  const project = JSON.parse(await fs.readFile(FIXTURE, 'utf8'));
  spreadNotes(project);
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'timeline-groups.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page
    .locator('[data-choice=apply]')
    .click({ timeout: 2000 })
    .catch(() => {});
  await expect(page.locator('section#timeline-view')).toBeVisible();
  await expect(page.locator('#timeline-view li.timeline-entry').first()).toBeVisible();
  const unscheduled = page.locator('details.timeline-unscheduled');
  if (!(await unscheduled.evaluate((el) => el.open))) await unscheduled.locator('summary').click();
}

async function showNoteBoard(page) {
  await view(page, 'card');
  await page.locator('[data-action=fit]').click();
  await expect(frame(page, DEV)).toBeVisible();
  await expect(frame(page, QA)).toBeVisible();
}

async function selectNotes(page, ids) {
  await card(page, ids[0]).click();
  for (const id of ids.slice(1)) await card(page, id).click({ modifiers: ['Shift'] });
  for (const id of ids) await expect(card(page, id), id).toHaveClass(/selected/);
}

async function expectDimmed(page, litIds) {
  for (const id of ALL_IDS) {
    if (litIds.includes(id)) await expect(row(page, id), id).not.toHaveClass(/is-dimmed/);
    else await expect(row(page, id), id).toHaveClass(/is-dimmed/);
  }
}

test('wrapping both top-level groups makes one Timeline chip and Undo restores the two', async ({
  page,
}) => {
  await openFixture(page);
  await showNoteBoard(page);
  await selectNotes(page, [...DEV_NOTES, ...QA_NOTES]);

  await expect(wrapButton(page)).toBeVisible();
  await expect(wrapButton(page)).toBeEnabled();
  await expect(wrapButton(page)).toContainText('Gộp thành nhóm cha');
  await expect(wrapButton(page)).toHaveAttribute('title', new RegExp(TIMELINE_SENTENCE));

  await wrapButton(page).click();
  await page.locator('[name=group-name]').fill('Release');
  await page.locator('[data-choice=save-group]').click();
  await expect(page.locator('#toast')).toBeVisible();
  await expect(page.locator('#toast')).toContainText('“Release”');
  await expect(page.locator('#toast')).toContainText('Trên Timeline');

  await page.locator('[data-map-view=timeline]').click();
  await expect(page.locator('section#timeline-view')).toBeVisible();
  await expect(chips(page)).toHaveCount(3);
  await expect(groupChip(page, DEV)).toHaveCount(0);
  await expect(groupChip(page, QA)).toHaveCount(0);
  const release = chips(page).filter({ hasText: 'Release' });
  await expect(release).toHaveCount(1);
  await expect(release.locator('.timeline-group-name')).toHaveText('Release');

  await release.click();
  await expect(release).toHaveAttribute('aria-pressed', 'true');
  await expectDimmed(page, LIT);

  // Undo the group edit (name) and the wrap: the two original chips come back.
  await projectAction(page, 'undo');
  await projectAction(page, 'undo');
  await expect(groupChip(page, DEV).locator('.timeline-group-name')).toHaveText('Development');
  await expect(groupChip(page, QA).locator('.timeline-group-name')).toHaveText('QA');
  await expect(chipNames(page)).not.toContainText(['Release']);
});

test('wrapping groups that stay off the Timeline chips shows no Timeline sentence', async ({
  page,
}) => {
  await openFixture(page);
  await showNoteBoard(page);
  // Two plain notes are a normal new group, not a wrap: no Timeline chip is replaced.
  await selectNotes(page, ['R', 'u1']);
  await expect(wrapButton(page)).toBeVisible();
  await expect(wrapButton(page)).not.toHaveAttribute('title', new RegExp(TIMELINE_SENTENCE));
  await expect(wrapButton(page)).not.toContainText('Gộp thành nhóm cha');
});

test('wrapping only the nested group is not a Timeline change', async ({ page }) => {
  await openFixture(page);
  await showNoteBoard(page);
  // grp-dev-test sits inside grp-dev, so its parent is not top level and no chip is replaced.
  await selectNotes(page, ['m4', 'm5', 'm6']);
  await expect(wrapButton(page)).toBeVisible();
  await expect(wrapButton(page)).not.toHaveAttribute('title', new RegExp(TIMELINE_SENTENCE));
});
