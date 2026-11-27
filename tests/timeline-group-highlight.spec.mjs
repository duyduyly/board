import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { locale, openRow, theme, view } from './ui-driver.mjs';

const FIXTURE = new URL('./fixtures/timeline-groups.json', import.meta.url);
const G1_TITLE = 'Software Modeling — UML · BPMN · C4';
const G1_MEMBERS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'];
const G2_MEMBERS = ['t1', 't2', 't3'];
const UNGROUPED = ['u1', 'u2'];
const ALL_IDS = ['R', 'G1', 'G2', ...G1_MEMBERS, ...G2_MEMBERS, ...UNGROUPED];
const DIMMED_OPACITY = 0.25;

const timelineView = (page) => page.locator('section#timeline-view');
const chips = (page) => page.locator('.timeline-groups button.timeline-group-chip');
const groupChip = (page, id) =>
  page.locator(`button.timeline-group-chip[data-timeline-group="${id}"]`);
const kindChip = (page, kind) =>
  page.locator(`button.timeline-group-chip[data-timeline-group-kind="${kind}"]`);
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
  // The undated root and group notes sit in the unscheduled list; open it so they can be checked.
  const unscheduled = page.locator('details.timeline-unscheduled');
  if (!(await unscheduled.evaluate((el) => el.open))) await unscheduled.locator('summary').click();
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

test('chips list the groups, the Ungrouped bucket and their counts', async ({ page }) => {
  await openFixture(page);
  await expect(page.locator('.timeline-groups')).toBeVisible();
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  await expect(chips(page)).toHaveCount(4);
  await expect(groupChip(page, 'G1').locator('.timeline-group-name')).toHaveText(G1_TITLE);
  await expect(groupChip(page, 'G1').locator('.timeline-group-count')).toHaveText('6');
  await expect(groupChip(page, 'G2').locator('.timeline-group-name')).toHaveText(
    'Software Testing',
  );
  await expect(groupChip(page, 'G2').locator('.timeline-group-count')).toHaveText('3');
  await expect(kindChip(page, 'ungrouped').locator('.timeline-group-count')).toHaveText('2');
  for (const chip of await chips(page).all())
    await expect(chip).toHaveAttribute('aria-pressed', /^(true|false)$/);
  // The root note is not offered as a group.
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

  await groupChip(page, 'G1').click();
  await expectPressed(groupChip(page, 'G1'));
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'false');
  // The group note itself stays at full opacity with its members; root, other groups and cards dim.
  await expectDimmed(page, without(['G1', ...G1_MEMBERS]));
  await expect(page.locator('.timeline-count')).not.toHaveText(countBefore ?? '');
  await expect(page.locator('.timeline-count')).toHaveText('Nổi bật 6/11 note');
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

  await groupChip(page, 'G1').click();
  await groupChip(page, 'G1').click();
  await expect(groupChip(page, 'G1')).toHaveAttribute('aria-pressed', 'false');
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  await expectDimmed(page, []);
  await expect(page.locator('.timeline-count')).toHaveText(countBefore ?? '');

  await kindChip(page, 'ungrouped').click();
  await expectPressed(kindChip(page, 'ungrouped'));
  await expectDimmed(page, without(UNGROUPED));
  // Only one chip is pressed at a time.
  await groupChip(page, 'G2').click();
  await expectDimmed(page, without(['G2', ...G2_MEMBERS]));
  await expect(page.locator('.timeline-group-chip[aria-pressed=true]')).toHaveCount(1);
  await expect(kindChip(page, 'ungrouped')).toHaveAttribute('aria-pressed', 'false');

  await kindChip(page, 'all').click();
  await expectPressed(kindChip(page, 'all'));
  await expectDimmed(page, []);
  await expect(page.locator('.timeline-count')).toHaveText(countBefore ?? '');
});

test('chips work with the keyboard and a focused dimmed card is not dimmed', async ({ page }) => {
  await openFixture(page);
  await groupChip(page, 'G1').focus();
  await expect(groupChip(page, 'G1')).toBeFocused();
  await page.keyboard.press('Enter');
  await expectPressed(groupChip(page, 'G1'));
  await page.keyboard.press('Tab');
  await expect(groupChip(page, 'G2')).toBeFocused();
  await page.keyboard.press('Space');
  await expectPressed(groupChip(page, 'G2'));
  await expectDimmed(page, without(['G2', ...G2_MEMBERS]));

  // A dimmed card that receives focus lights up while it is being used.
  await expect(row(page, 'm1')).toHaveClass(/is-dimmed/);
  await row(page, 'm1').locator('button.timeline-title').focus();
  await expectOpacity(page, 'm1', 1);
  await groupChip(page, 'G2').focus();
  await expectOpacity(page, 'm1', DIMMED_OPACITY);
});

test('renaming the highlighted group updates its chip and keeps the highlight', async ({
  page,
}) => {
  await openFixture(page);
  await groupChip(page, 'G2').click();
  await row(page, 'G2').locator('button.timeline-title').click();
  await page.locator('#overview-text').fill('Quality Assurance');
  await page.locator('#card-overview-editor button[type=submit]').click();
  await expect(groupChip(page, 'G2').locator('.timeline-group-name')).toHaveText(
    'Quality Assurance',
  );
  await expectPressed(groupChip(page, 'G2'));
  await expectDimmed(page, without(['G2', ...G2_MEMBERS]));
});

test('a link drawn from a group in Mind Map joins it, and Undo takes it out again', async ({
  page,
}) => {
  await openFixture(page);
  await view(page, 'mind');
  const card = (id) => page.locator(`.graph-card[data-id="${id}"]`);
  await card('G2').locator('.connector').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#connect-hint')).toBeVisible();
  await card('u1').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#connect-hint')).toBeHidden();
  await page.locator('[data-map-view=timeline]').click();
  await expect(timelineView(page)).toBeVisible();
  await expect(groupChip(page, 'G2').locator('.timeline-group-count')).toHaveText('4');
  await expect(kindChip(page, 'ungrouped').locator('.timeline-group-count')).toHaveText('1');

  await page.locator('[data-action=undo]').first().click();
  await expect(groupChip(page, 'G2').locator('.timeline-group-count')).toHaveText('3');
  await expect(kindChip(page, 'ungrouped').locator('.timeline-group-count')).toHaveText('2');
});

test('changing a member date reorders the Timeline and keeps the highlight', async ({ page }) => {
  await openFixture(page);
  await groupChip(page, 'G1').click();
  const before = await orderedIds(page);
  await row(page, 'm1').locator('button.timeline-date').click();
  await page.locator('#schedule-start').fill('2026-12-01');
  await page.locator('#card-schedule-editor button[type=submit]').click();
  await expect(page.locator('#card-schedule-editor')).not.toBeVisible();
  await expect.poll(() => orderedIds(page)).not.toEqual(before);
  expect((await orderedIds(page)).at(-1)).toBe('m1');
  await expectPressed(groupChip(page, 'G1'));
  await expectDimmed(page, without(['G1', ...G1_MEMBERS]));
});

test('deleting the highlighted group falls back to All and drops its chip', async ({ page }) => {
  await openFixture(page);
  await groupChip(page, 'G1').click();
  await page.locator('[data-map-view=card]').click();
  await openRow(page, page.locator('.card-row[data-card-id="G1"]'));
  await expect(page.locator('#detail-panel')).toBeVisible();
  await page.locator('#panel-tabs button').nth(2).click();
  await page.locator('#delete').click();
  const confirm = page.locator('#modal [data-choice=remove]');
  if (await confirm.isVisible({ timeout: 1000 }).catch(() => false)) await confirm.click();
  await expect(page.locator('.graph-card[data-id="G1"]')).toHaveCount(0);
  await page.locator('[data-map-view=timeline]').click();
  await expect(timelineView(page)).toBeVisible();
  await expect(groupChip(page, 'G1')).toHaveCount(0);
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.timeline-group-chip[aria-pressed=true]')).toHaveCount(1);
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);
});

test('highlight survives language and theme changes with translated labels', async ({ page }) => {
  await openFixture(page);
  await expect(kindChip(page, 'all')).toContainText('Tất cả');
  await expect(kindChip(page, 'ungrouped')).toContainText('Chưa thuộc nhóm');
  await groupChip(page, 'G1').click();
  await locale(page, 'en');
  await expect(kindChip(page, 'all')).toContainText('All');
  await expect(kindChip(page, 'ungrouped')).toContainText('Ungrouped');
  await expect(groupChip(page, 'G1').locator('.timeline-group-name')).toHaveText(G1_TITLE);
  await expect(groupChip(page, 'G1')).toHaveAttribute('aria-label', /Highlight group .*6 notes/);
  await expect(page.locator('.timeline-count')).toContainText(/Highlighting \d+ of \d+ notes/);
  await expectPressed(groupChip(page, 'G1'));
  await expectDimmed(page, without(['G1', ...G1_MEMBERS]));
  await theme(page);
  await expectPressed(groupChip(page, 'G1'));
  await expectDimmed(page, without(['G1', ...G1_MEMBERS]));
  await locale(page, 'vi');
  await expect(page.locator('.timeline-count')).toContainText('Nổi bật');
});

test('reduced motion removes the dimming transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openFixture(page);
  await groupChip(page, 'G1').click();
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

test('a narrow window keeps the group row inside the page without overflow', async ({ page }) => {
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
  await expect(groupChip(page, 'G1')).toBeVisible();
  // Selecting a group must not reflow the toolbar or shift the strip and the chips.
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
  await groupChip(page, 'G1').click();
  await expectPressed(groupChip(page, 'G1'));
  expect(await layout()).toEqual(before);
});

test('a project without Mind Map branches shows no group row', async ({ page }) => {
  await openFixture(page, (project) => {
    project.relations = project.relations.filter(
      (relation) => !relation.extensions?.['card-atlas:mind-map'],
    );
  });
  await expect(page.locator('.timeline-groups')).toBeHidden();
  await expect(chips(page)).toHaveCount(0);
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);
});
