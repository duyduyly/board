import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { projectAction, view } from './ui-driver.mjs';

const FIXTURE = new URL('./fixtures/timeline-groups.json', import.meta.url);
const DEV = 'grp-dev';
const QA = 'grp-qa';
const OTHER_NODES = ['grp-bedroom', 'grp-kitchen', 'grp-solo', 'grp-undated'];
// Every frame note of grp-dev (with nested grp-dev-test) and grp-qa: the members of the wrapped node.
const DEV_NOTES = ['G1', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6'];
const QA_NOTES = ['G2', 't1', 't2', 't3'];
const TIMELINE_SENTENCE = 'Trên Timeline, nhóm cha sẽ là một node';

const nodes = (page) =>
  page.locator('#timeline-view .timeline-group-node, #timeline-view .timeline-group-row');
const node = (page, id) => page.locator(`#timeline-view [data-group-id="${id}"]`);
const noteChips = (page) =>
  page.locator('button.timeline-group-chip[data-timeline-group-kind="note"]');
const noteChip = (page, title) =>
  page.locator('button.timeline-group-chip[data-timeline-group-kind="note"]', { hasText: title });
const frame = (page, id) => page.locator(`.group-frame[data-group-id="${id}"]`);
const card = (page, id) => page.locator(`.graph-card[data-id="${id}"]`);
const wrapButton = (page) => page.locator('[data-action=group-create]');
const groupIdByTitle = (page, title) =>
  page.evaluate(async (name) => {
    const { store } = await import('/assets/js/app.js');
    return store.project.extensions['card-atlas:groups'].groups.find((g) => g.title === name).id;
  }, title);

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

async function expectLit(page, litIds, allIds) {
  for (const id of allIds) {
    if (litIds.includes(id)) await expect(node(page, id), id).not.toHaveClass(/is-dimmed/);
    else await expect(node(page, id), id).toHaveClass(/is-dimmed/);
  }
}

test('wrapping both top-level groups makes one Timeline node and Undo restores the two', async ({
  page,
}) => {
  await openFixture(page);
  // Before the wrap the two groups are separate nodes next to the four unrelated ones.
  await expect(nodes(page)).toHaveCount(6);
  await showNoteBoard(page);
  await selectNotes(page, [...DEV_NOTES, ...QA_NOTES]);

  await expect(wrapButton(page)).toBeVisible();
  await expect(wrapButton(page)).toBeEnabled();
  await expect(wrapButton(page)).toContainText('Gộp thành nhóm cha');
  await expect(wrapButton(page)).toHaveAttribute('title', new RegExp(TIMELINE_SENTENCE));
  await expect(wrapButton(page)).not.toHaveAttribute('title', /chip/);

  await wrapButton(page).click();
  await page.locator('[name=group-name]').fill('Release');
  await page.locator('[data-choice=save-group]').click();
  await expect(page.locator('#toast')).toBeVisible();
  await expect(page.locator('#toast')).toContainText('“Release”');
  await expect(page.locator('#toast')).toContainText('Trên Timeline');
  await expect(page.locator('#toast')).toContainText('một node');

  await page.locator('[data-map-view=timeline]').click();
  await expect(page.locator('section#timeline-view')).toBeVisible();
  const releaseId = await groupIdByTitle(page, 'Release');
  // The wrapped parent is the single node; the two inner groups are annotations, not nodes.
  await expect(nodes(page)).toHaveCount(5);
  await expect(node(page, DEV)).toHaveCount(0);
  await expect(node(page, QA)).toHaveCount(0);
  const release = node(page, releaseId);
  await expect(release).toHaveCount(1);
  await expect(release.locator('.timeline-group-title')).toHaveText('Release');
  await expect(release.locator('.timeline-group-toggle')).toHaveText(
    `${DEV_NOTES.length + QA_NOTES.length} note`,
  );

  // Notes that linked into the inner groups now highlight the wrapped node.
  await expect(noteChips(page)).toHaveCount(4);
  await noteChip(page, 'Weekly review').click();
  await expect(noteChip(page, 'Weekly review')).toHaveAttribute('aria-pressed', 'true');
  await expectLit(page, [releaseId], [releaseId, ...OTHER_NODES]);

  // Undo the group edit (name) and the wrap: the two original nodes come back.
  await projectAction(page, 'undo');
  await projectAction(page, 'undo');
  await expect(nodes(page)).toHaveCount(6);
  await expect(node(page, DEV).locator('.timeline-group-title')).toHaveText('Development');
  await expect(node(page, QA).locator('.timeline-group-title')).toHaveText('QA');
  await expect(node(page, releaseId)).toHaveCount(0);
  for (const id of OTHER_NODES) await expect(node(page, id)).toHaveCount(1);
});

test('wrapping groups that stay off the Timeline nodes shows no Timeline sentence', async ({
  page,
}) => {
  await openFixture(page);
  await showNoteBoard(page);
  // Two plain notes are a normal new group, not a wrap: no Timeline node is replaced.
  await selectNotes(page, ['R', 'u1']);
  await expect(wrapButton(page)).toBeVisible();
  await expect(wrapButton(page)).not.toHaveAttribute('title', new RegExp(TIMELINE_SENTENCE));
  await expect(wrapButton(page)).not.toContainText('Gộp thành nhóm cha');
});

test('wrapping only the nested group is not a Timeline change', async ({ page }) => {
  await openFixture(page);
  await showNoteBoard(page);
  // grp-dev-test sits inside grp-dev, so its parent is not top level and no node is replaced.
  await selectNotes(page, ['m4', 'm5', 'm6']);
  await expect(wrapButton(page)).toBeVisible();
  await expect(wrapButton(page)).not.toHaveAttribute('title', new RegExp(TIMELINE_SENTENCE));
});
