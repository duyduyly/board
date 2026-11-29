import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { locale, projectAction, theme } from './ui-driver.mjs';

const FIXTURE = new URL('./fixtures/timeline-groups.json', import.meta.url);
const DEV = 'grp-dev';
const QA = 'grp-qa';
const DEV_DESCRIPTION = 'Build and ship the core features.';
// Nested grp-dev-test notes (m4..m6) light with grp-dev; u2 joins through the group's arrow.
const DEV_MEMBERS = ['G1', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'u2'];
const QA_MEMBERS = ['G2', 't1', 't2', 't3'];
const UNGROUPED = ['R', 'u1'];
const ALL_IDS = [...DEV_MEMBERS, ...QA_MEMBERS, ...UNGROUPED];
const DIMMED_OPACITY = 0.25;

const timelineView = (page) => page.locator('section#timeline-view');
const chips = (page) => page.locator('.timeline-groups button.timeline-group-chip');
const groupChip = (page, id) =>
  page.locator(`button.timeline-group-chip[data-timeline-group="${id}"]`);
const kindChip = (page, kind) =>
  page.locator(`button.timeline-group-chip[data-timeline-group-kind="${kind}"]`);
const description = (page) => page.locator('#timeline-group-description');
const frame = (page, id) => page.locator(`.group-frame[data-group-id="${id}"]`);
/** Dated entry or unscheduled list item for a card. */
const row = (page, id) =>
  page.locator(
    `#timeline-view li.timeline-entry[data-card-id="${id}"], #timeline-view details.timeline-unscheduled li[data-card-id="${id}"]`,
  );
const orderedIds = (page) =>
  page
    .locator('#timeline-view li.timeline-entry')
    .evaluateAll((els) => els.map((el) => el.dataset.cardId));
const boxes = (page) =>
  page
    .locator('#timeline-view li.timeline-entry .timeline-card')
    .evaluateAll((els) => els.map((el) => JSON.stringify(el.getBoundingClientRect().toJSON())));
const without = (ids) => ALL_IDS.filter((id) => !ids.includes(id));
const expectPressed = (locator) => expect(locator).toHaveAttribute('aria-pressed', 'true');
const memberIdsOf = (page, groupId) =>
  page.evaluate(async (id) => {
    const { store } = await import('/assets/js/app.js');
    const group = store.project.extensions['card-atlas:groups'].groups.find((g) => g.id === id);
    return group
      ? { cardIds: group.cardIds, links: (group.links || []).map((l) => l.source) }
      : null;
  }, groupId);

async function openFixture(page, mutate) {
  const project = JSON.parse(await fs.readFile(FIXTURE, 'utf8'));
  if (mutate) mutate(project);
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
  await expect(timelineView(page)).toBeVisible();
  await expect(page.locator('#timeline-view li.timeline-entry').first()).toBeVisible();
  // The undated notes sit in the unscheduled list; open it so they can be checked.
  const unscheduled = page.locator('details.timeline-unscheduled');
  if (!(await unscheduled.evaluate((el) => el.open))) await unscheduled.locator('summary').click();
}

async function showNoteBoard(page) {
  await page.locator('[data-map-view=card]').click();
  await expect(page.locator('[data-map-view=card]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-action=fit]').click();
  await expect(frame(page, DEV)).toBeVisible();
}

async function showTimeline(page) {
  await page.locator('[data-map-view=timeline]').click();
  await expect(timelineView(page)).toBeVisible();
}

// A dated entry dims its card (the li keeps the layout); an unscheduled item dims the li itself.
async function expectOpacity(page, id, value) {
  await expect
    .poll(() =>
      row(page, id).evaluate((el) => {
        const target = el.matches('.timeline-entry') ? el.querySelector('.timeline-card') : el;
        return Number(window.getComputedStyle(target).opacity);
      }),
    )
    .toBeCloseTo(value, 2);
}
async function expectDimmed(page, dimmedIds) {
  for (const id of ALL_IDS) {
    const dimmed = dimmedIds.includes(id);
    if (dimmed) await expect(row(page, id), id).toHaveClass(/is-dimmed/);
    else await expect(row(page, id), id).not.toHaveClass(/is-dimmed/);
    await expectOpacity(page, id, dimmed ? DIMMED_OPACITY : 1);
  }
}

test('chips list the outermost groups, the Ungrouped bucket and their counts', async ({ page }) => {
  await openFixture(page);
  await expect(page.locator('.timeline-groups')).toBeVisible();
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  // All, Development, QA and Ungrouped: no chip for the nested group or the node-board group.
  await expect(chips(page)).toHaveCount(4);
  await expect(groupChip(page, DEV).locator('.timeline-group-name')).toHaveText('Development');
  await expect(groupChip(page, DEV).locator('.timeline-group-count')).toHaveText('8');
  await expect(groupChip(page, QA).locator('.timeline-group-name')).toHaveText('QA');
  await expect(groupChip(page, QA).locator('.timeline-group-count')).toHaveText('4');
  await expect(kindChip(page, 'ungrouped').locator('.timeline-group-count')).toHaveText('2');
  for (const chip of await chips(page).all())
    await expect(chip).toHaveAttribute('aria-pressed', /^(true|false)$/);
  await expect(groupChip(page, 'grp-dev-test')).toHaveCount(0);
  await expect(groupChip(page, 'grp-board')).toHaveCount(0);
  // Mind Map branches create no chip (the fixture still has them), and the root is just a note.
  await expect(groupChip(page, 'G1')).toHaveCount(0);
  await expect(groupChip(page, 'R')).toHaveCount(0);
  await expectDimmed(page, []);
});

test('highlighting a group dims the rest and keeps order, size and colours unchanged', async ({
  page,
}) => {
  await openFixture(page);
  const order = await orderedIds(page);
  const geometry = await boxes(page);
  const cardBackground = () =>
    row(page, 'u1')
      .locator('.timeline-card')
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
  const background = await cardBackground();
  const countBefore = await page.locator('.timeline-count').textContent();

  await groupChip(page, DEV).click();
  await expectPressed(groupChip(page, DEV));
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'false');
  // Lit = the group's members (frame notes, nested group notes and arrow sources); the rest dim.
  await expectDimmed(page, without(DEV_MEMBERS));
  await expect(page.locator('.timeline-count')).not.toHaveText(countBefore ?? '');
  await expect(page.locator('.timeline-count')).toHaveText(/^Nổi bật 7\/\d+ note$/);
  expect(await orderedIds(page)).toEqual(order);
  expect(await boxes(page)).toEqual(geometry);
  expect(await cardBackground()).toBe(background);
  await expect(row(page, 'u1')).toBeVisible();
});

test('a second click, another chip and the All chip switch or clear the highlight', async ({
  page,
}) => {
  await openFixture(page);
  const countBefore = await page.locator('.timeline-count').textContent();

  await groupChip(page, DEV).click();
  await groupChip(page, DEV).click();
  await expect(groupChip(page, DEV)).toHaveAttribute('aria-pressed', 'false');
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  await expectDimmed(page, []);
  await expect(page.locator('.timeline-count')).toHaveText(countBefore ?? '');

  await kindChip(page, 'ungrouped').click();
  await expectPressed(kindChip(page, 'ungrouped'));
  await expectDimmed(page, without(UNGROUPED));
  // Only one chip is pressed at a time.
  await groupChip(page, QA).click();
  await expectDimmed(page, without(QA_MEMBERS));
  await expect(page.locator('.timeline-group-chip[aria-pressed=true]')).toHaveCount(1);
  await expect(kindChip(page, 'ungrouped')).toHaveAttribute('aria-pressed', 'false');

  await kindChip(page, 'all').click();
  await expectPressed(kindChip(page, 'all'));
  await expectDimmed(page, []);
  await expect(page.locator('.timeline-count')).toHaveText(countBefore ?? '');
});

test('chips work with the keyboard and a focused dimmed card is not dimmed', async ({ page }) => {
  await openFixture(page);
  await groupChip(page, DEV).focus();
  await expect(groupChip(page, DEV)).toBeFocused();
  await page.keyboard.press('Enter');
  await expectPressed(groupChip(page, DEV));
  await page.keyboard.press('Tab');
  await expect(groupChip(page, QA)).toBeFocused();
  await page.keyboard.press('Space');
  await expectPressed(groupChip(page, QA));
  await expectDimmed(page, without(QA_MEMBERS));

  // A dimmed card that receives focus lights up while it is being used.
  await expect(row(page, 'm1')).toHaveClass(/is-dimmed/);
  await row(page, 'm1').locator('button.timeline-title').focus();
  await expectOpacity(page, 'm1', 1);
  await groupChip(page, QA).focus();
  await expectOpacity(page, 'm1', DIMMED_OPACITY);
});

test('the description line shows for a group with a description and hides for one without', async ({
  page,
}) => {
  await openFixture(page);
  await expect(description(page)).toBeHidden();
  await groupChip(page, DEV).click();
  await expect(description(page)).toBeVisible();
  await expect(description(page)).toHaveText(DEV_DESCRIPTION);
  await expect(groupChip(page, DEV)).toHaveAttribute(
    'aria-describedby',
    'timeline-group-description',
  );
  await expect(groupChip(page, QA)).not.toHaveAttribute('aria-describedby', /.+/);

  await groupChip(page, QA).click();
  await expect(description(page)).toBeHidden();
  await expect(groupChip(page, QA)).not.toHaveAttribute('aria-describedby', /.+/);
  await expect(groupChip(page, DEV)).not.toHaveAttribute('aria-describedby', /.+/);

  await groupChip(page, DEV).click();
  await expect(description(page)).toBeVisible();
  await kindChip(page, 'all').click();
  await expect(description(page)).toBeHidden();
});

test('renaming a group in its frame editor updates its chip and keeps the highlight', async ({
  page,
}) => {
  await openFixture(page);
  await groupChip(page, DEV).click();
  await showNoteBoard(page);
  await frame(page, DEV).locator('[data-group-action=edit]').click();
  await page.locator('#group-name').fill('Engineering');
  await page.locator('[data-choice=save-group]').click();
  await showTimeline(page);
  await expect(groupChip(page, DEV).locator('.timeline-group-name')).toHaveText('Engineering');
  await expectPressed(groupChip(page, DEV));
  await expectDimmed(page, without(DEV_MEMBERS));
  await expect(description(page)).toHaveText(DEV_DESCRIPTION);
});

test('an arrow drawn from a note into a group makes it a member, and Undo takes it out', async ({
  page,
}) => {
  await openFixture(page);
  await showNoteBoard(page);
  await page.locator('.graph-card[data-id=u1] .connector').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#connect-hint')).toBeVisible();
  await frame(page, QA).locator('.group-frame-handle').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#connect-hint')).toBeHidden();
  expect((await memberIdsOf(page, QA)).links).toContain('u1');

  await showTimeline(page);
  await expect(groupChip(page, QA).locator('.timeline-group-count')).toHaveText('5');
  await expect(kindChip(page, 'ungrouped').locator('.timeline-group-count')).toHaveText('1');
  await groupChip(page, QA).click();
  await expectDimmed(page, without([...QA_MEMBERS, 'u1']));

  await projectAction(page, 'undo');
  await expect(groupChip(page, QA).locator('.timeline-group-count')).toHaveText('4');
  await expect(kindChip(page, 'ungrouped').locator('.timeline-group-count')).toHaveText('2');
  expect((await memberIdsOf(page, QA)).links).not.toContain('u1');
});

test('ungrouping the highlighted group drops its chip and falls back to All', async ({ page }) => {
  await openFixture(page);
  await groupChip(page, DEV).click();
  await showNoteBoard(page);
  await frame(page, DEV).locator('[data-group-action=ungroup]').click();
  await expect(frame(page, DEV)).toHaveCount(0);
  await showTimeline(page);
  await expect(groupChip(page, DEV)).toHaveCount(0);
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.timeline-group-chip[aria-pressed=true]')).toHaveCount(1);
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);
  await expect(description(page)).toBeHidden();
});

test('a nested group has no chip and its notes light with the outermost group', async ({
  page,
}) => {
  await openFixture(page);
  await expect(groupChip(page, 'grp-dev-test')).toHaveCount(0);
  await groupChip(page, DEV).click();
  for (const id of ['m4', 'm5', 'm6']) {
    await expect(row(page, id), id).not.toHaveClass(/is-dimmed/);
    await expectOpacity(page, id, 1);
  }
  await groupChip(page, QA).click();
  for (const id of ['m4', 'm5', 'm6']) await expect(row(page, id), id).toHaveClass(/is-dimmed/);
});

test('highlight survives language and theme changes with translated labels', async ({ page }) => {
  await openFixture(page);
  await expect(kindChip(page, 'all')).toContainText('Tất cả');
  await expect(kindChip(page, 'ungrouped')).toContainText('Chưa thuộc nhóm');
  await groupChip(page, DEV).click();
  await locale(page, 'en');
  await expect(kindChip(page, 'all')).toContainText('All');
  await expect(kindChip(page, 'ungrouped')).toContainText('Ungrouped');
  // Group names and descriptions are user content and stay as written.
  await expect(groupChip(page, DEV).locator('.timeline-group-name')).toHaveText('Development');
  await expect(description(page)).toHaveText(DEV_DESCRIPTION);
  await expect(groupChip(page, DEV)).toHaveAttribute('aria-label', /Highlight group .*8 notes/);
  await expect(page.locator('.timeline-count')).toContainText(/Highlighting \d+ of \d+ notes/);
  await expectPressed(groupChip(page, DEV));
  await expectDimmed(page, without(DEV_MEMBERS));
  await theme(page);
  await expectPressed(groupChip(page, DEV));
  await expectDimmed(page, without(DEV_MEMBERS));
  await expect(description(page)).toBeVisible();
  await locale(page, 'vi');
  await expect(page.locator('.timeline-count')).toContainText('Nổi bật');
});

test('reduced motion removes the dimming transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openFixture(page);
  await groupChip(page, DEV).click();
  await expect(row(page, 'u1')).toHaveClass(/is-dimmed/);
  const transitions = await row(page, 'u1').evaluate((el) => {
    const style = window.getComputedStyle(el.querySelector('.timeline-card'));
    const durations = style.transitionDuration.split(',').map((value) => parseFloat(value));
    return style.transitionProperty.split(',').map((property, index) => ({
      property: property.trim(),
      seconds: durations[index % durations.length],
    }));
  });
  for (const { property, seconds } of transitions)
    if (property === 'opacity' || property === 'all') expect(seconds).toBe(0);
  await expectOpacity(page, 'u1', DIMMED_OPACITY);
});

test('a narrow window keeps the group row inside the page without overflow or reflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await openFixture(page);
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const groups = document.querySelector('.timeline-groups');
    return {
      page: doc.scrollWidth - doc.clientWidth,
      right: groups.getBoundingClientRect().right,
      width: doc.clientWidth,
    };
  });
  expect(overflow.page).toBeLessThanOrEqual(0);
  expect(overflow.right).toBeLessThanOrEqual(overflow.width);
  await expect(groupChip(page, DEV)).toBeVisible();
  // Selecting a group (with a description line) must not reflow the toolbar, chips or strip.
  const layout = () =>
    page.evaluate(() => ({
      toolbar: document.querySelector('.timeline-toolbar').getBoundingClientRect().height,
      chips: [...document.querySelectorAll('.timeline-group-chip')].map((chip) => {
        const box = chip.getBoundingClientRect();
        return [box.x, box.y, box.width];
      }),
      card: document.querySelector('.timeline-entry .timeline-card').getBoundingClientRect().top,
    }));
  const before = await layout();
  await groupChip(page, DEV).click();
  await expectPressed(groupChip(page, DEV));
  await expect(description(page)).toBeVisible();
  expect(await layout()).toEqual(before);
  await groupChip(page, QA).click();
  await expect(description(page)).toBeHidden();
  expect(await layout()).toEqual(before);
});

test('a project without groups shows no group row, even with Mind Map branches', async ({
  page,
}) => {
  await openFixture(page, (project) => {
    delete project.extensions['card-atlas:groups'];
  });
  await expect(page.locator('.timeline-groups')).toBeHidden();
  await expect(chips(page)).toHaveCount(0);
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);
});
