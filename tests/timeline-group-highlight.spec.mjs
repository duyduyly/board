import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { locale, projectAction, theme, view } from './ui-driver.mjs';

// Timeline group mode (E077): outermost project-board groups are the nodes; chips are the notes that
// link into them (plus Other) and light the linked nodes.
const FIXTURE = new URL('./fixtures/timeline-groups.json', import.meta.url);
const DEV = 'grp-dev';
const QA = 'grp-qa';
const BEDROOM = 'grp-bedroom';
const KITCHEN = 'grp-kitchen';
const SOLO = 'grp-solo';
const UNDATED = 'grp-undated';
const ALL_GROUPS = [DEV, QA, BEDROOM, KITCHEN, SOLO, UNDATED];
const DEV_DESCRIPTION = 'Build and ship the core features.';
// Chip notes in the order the Timeline lists them: first linked group, then card order.
const NOTE_CHIPS = ['u1', 'u2', 'b1', 'c1'];
const OTHER_GROUPS = [QA, SOLO, UNDATED];
const DIMMED_OPACITY = 0.25;

const timelineView = (page) => page.locator('section#timeline-view');
const chips = (page) => page.locator('.timeline-groups button.timeline-group-chip');
const noteChip = (page, id) =>
  page.locator(`button.timeline-group-chip[data-timeline-chip="${id}"]`);
const kindChip = (page, kind) =>
  page.locator(`button.timeline-group-chip[data-timeline-group-kind="${kind}"]`);
const description = (page) => page.locator('#timeline-group-description');
const frame = (page, id) => page.locator(`.group-frame[data-group-id="${id}"]`);
/** Dated group node or unscheduled group row. */
const node = (page, id) => page.locator(`#timeline-view [data-group-id="${id}"]`);
const nodeTitle = (page, id) => node(page, id).locator('button.timeline-group-title');
const toggle = (page, id) => node(page, id).locator('button.timeline-group-toggle');
const selectedCardIds = (page) =>
  page.locator('.graph-card.selected').evaluateAll((els) => els.map((el) => el.dataset.id).sort());
const orderedGroupIds = (page) =>
  page
    .locator('#timeline-view li.timeline-group-node')
    .evaluateAll((els) => els.map((el) => el.dataset.groupId));
const boxes = (page) =>
  page
    .locator('#timeline-view li.timeline-group-node .timeline-card')
    .evaluateAll((els) => els.map((el) => JSON.stringify(el.getBoundingClientRect().toJSON())));
const without = (ids) => ALL_GROUPS.filter((id) => !ids.includes(id));
const expectPressed = (locator) => expect(locator).toHaveAttribute('aria-pressed', 'true');
const linkSourcesOf = (page, groupId) =>
  page.evaluate(async (id) => {
    const { store } = await import('/assets/js/app.js');
    const group = store.project.extensions['card-atlas:groups'].groups.find((g) => g.id === id);
    return group ? (group.links || []).map((l) => l.source) : null;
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
  // A closed list does not run transitions, so the undated group row is checked with it open.
  await openUnscheduled(page);
}

/** Opens the unscheduled list so undated group rows can be read and clicked. */
async function openUnscheduled(page) {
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

// A dated node dims its card (the li keeps the layout); an unscheduled row dims the li itself.
async function expectOpacity(page, id, value) {
  await expect
    .poll(
      () =>
        node(page, id).evaluate((el) => {
          const target = el.matches('.timeline-entry') ? el.querySelector('.timeline-card') : el;
          return Number(window.getComputedStyle(target).opacity);
        }),
      { message: id },
    )
    .toBeCloseTo(value, 2);
}
async function expectDimmed(page, dimmedIds) {
  for (const id of ALL_GROUPS) {
    const dimmed = dimmedIds.includes(id);
    if (dimmed) await expect(node(page, id), id).toHaveClass(/is-dimmed/);
    else await expect(node(page, id), id).not.toHaveClass(/is-dimmed/);
    await expectOpacity(page, id, dimmed ? DIMMED_OPACITY : 1);
  }
}

test('groups are nodes: nested groups and node-board groups are not, undated groups are rows', async ({
  page,
}) => {
  await openFixture(page);
  await openUnscheduled(page);
  // Dated nodes in date order; the group without a dated note is a row under Unscheduled.
  expect(await orderedGroupIds(page)).toEqual([DEV, QA, BEDROOM, KITCHEN, SOLO]);
  await expect(page.locator('#timeline-view li.timeline-entry[data-card-id]')).toHaveCount(0);
  await expect(
    page.locator('details.timeline-unscheduled li.timeline-group-row[data-group-id]'),
  ).toHaveCount(1);
  await expect(node(page, UNDATED)).toHaveClass(/timeline-group-row/);
  await expect(node(page, 'grp-dev-test')).toHaveCount(0);
  await expect(node(page, 'grp-board')).toHaveCount(0);
  await expect(nodeTitle(page, DEV)).toHaveText('Development');
  await expect(page.locator('.timeline-count')).toHaveText('6 nhóm trên Timeline');
  await expect(page.locator('.timeline-add-group')).toBeVisible();
  await expect(page.locator('.timeline-add')).toBeHidden();
  // The notes of the nested group belong to the outermost node; links add no member. The count
  // opens exactly those notes on Note Board instead of expanding a list.
  await expect(toggle(page, DEV)).not.toHaveAttribute('aria-expanded', /.*/);
  // Status is Auto by default: a menu button named as following the notes.
  const chip = node(page, DEV).locator(
    'button.timeline-status-chip[data-timeline-action="group-status"]',
  );
  await expect(chip).toHaveClass(/is-derived/);
  await expect(chip).toHaveAttribute('aria-label', /Đổi trạng thái nhóm: .+ \(theo các note\)/);
  await expect(chip).toHaveAttribute('aria-haspopup', 'menu');
  await expect(node(page, DEV).locator('button.timeline-open')).toBeVisible();
  await toggle(page, DEV).click();
  await expect(timelineView(page)).not.toBeVisible();
  await expect(page.locator('[data-map-view=card]')).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(() => selectedCardIds(page))
    .toEqual(['G1', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6']);
  for (const id of ['G1', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6'])
    await expect(page.locator(`.graph-card[data-id="${id}"]`), id).toBeInViewport();
});

test('chips list the notes that link into groups, then Other, with their counts', async ({
  page,
}) => {
  await openFixture(page);
  await expect(page.locator('.timeline-groups')).toBeVisible();
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  // All, four note chips and Other: no chip for a group, a nested group or an unlinked note.
  await expect(chips(page)).toHaveCount(6);
  const chipNotes = await page
    .locator('button.timeline-group-chip[data-timeline-group-kind=note]')
    .evaluateAll((els) => els.map((el) => el.dataset.timelineChip));
  expect(chipNotes).toEqual(NOTE_CHIPS);
  await expect(noteChip(page, 'u1').locator('.timeline-group-name')).toHaveText('Reading list');
  await expect(noteChip(page, 'u1').locator('.timeline-group-count')).toHaveText('1');
  await expect(noteChip(page, 'c1').locator('.timeline-group-count')).toHaveText('2');
  await expect(kindChip(page, 'other').locator('.timeline-group-count')).toHaveText('3');
  for (const chip of await chips(page).all())
    await expect(chip).toHaveAttribute('aria-pressed', /^(true|false)$/);
  await expect(noteChip(page, 'R')).toHaveCount(0);
  await expectDimmed(page, []);
});

test('a note chip lights the group it links to and keeps order, size and colours unchanged', async ({
  page,
}) => {
  await openFixture(page);
  const order = await orderedGroupIds(page);
  const geometry = await boxes(page);
  const cardBackground = () =>
    node(page, QA)
      .locator('.timeline-card')
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
  const background = await cardBackground();
  const countBefore = await page.locator('.timeline-count').textContent();

  await noteChip(page, 'u1').click();
  await expectPressed(noteChip(page, 'u1'));
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'false');
  await expectDimmed(page, without([DEV]));
  await expect(page.locator('.timeline-count')).not.toHaveText(countBefore ?? '');
  await expect(page.locator('.timeline-count')).toHaveText('Nổi bật 1/6 nhóm');
  expect(await orderedGroupIds(page)).toEqual(order);
  expect(await boxes(page)).toEqual(geometry);
  expect(await cardBackground()).toBe(background);
  await expect(node(page, QA)).toBeVisible();
});

test('a note linked into two groups lights both, Other lights the unlinked groups', async ({
  page,
}) => {
  await openFixture(page);
  await noteChip(page, 'c1').click();
  await expectDimmed(page, without([BEDROOM, KITCHEN]));
  await expect(page.locator('.timeline-count')).toHaveText('Nổi bật 2/6 nhóm');
  await kindChip(page, 'other').click();
  await expectPressed(kindChip(page, 'other'));
  await expect(page.locator('.timeline-group-chip[aria-pressed=true]')).toHaveCount(1);
  await expectDimmed(page, without(OTHER_GROUPS));
  await expect(page.locator('.timeline-count')).toHaveText('Nổi bật 3/6 nhóm');
});

test('a second click and the All chip clear the highlight', async ({ page }) => {
  await openFixture(page);
  const countBefore = await page.locator('.timeline-count').textContent();

  await noteChip(page, 'u2').click();
  await noteChip(page, 'u2').click();
  await expect(noteChip(page, 'u2')).toHaveAttribute('aria-pressed', 'false');
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  await expectDimmed(page, []);
  await expect(page.locator('.timeline-count')).toHaveText(countBefore ?? '');

  await kindChip(page, 'other').click();
  await kindChip(page, 'other').click();
  await expectPressed(kindChip(page, 'all'));
  await expectDimmed(page, []);

  await noteChip(page, 'b1').click();
  await expectDimmed(page, without([BEDROOM]));
  await kindChip(page, 'all').click();
  await expectPressed(kindChip(page, 'all'));
  await expectDimmed(page, []);
  await expect(page.locator('.timeline-count')).toHaveText(countBefore ?? '');
});

test('chips work with the keyboard and a focused dimmed node is not dimmed', async ({ page }) => {
  await openFixture(page);
  await noteChip(page, 'u1').focus();
  await expect(noteChip(page, 'u1')).toBeFocused();
  await page.keyboard.press('Enter');
  await expectPressed(noteChip(page, 'u1'));
  await page.keyboard.press('Tab');
  await expect(noteChip(page, 'u2')).toBeFocused();
  await page.keyboard.press('Space');
  await expectPressed(noteChip(page, 'u2'));
  await expectDimmed(page, without([DEV]));
  await noteChip(page, 'b1').focus();
  await page.keyboard.press('Enter');
  await expectDimmed(page, without([BEDROOM]));

  // A dimmed node that receives focus lights up while it is being used.
  await expect(node(page, QA)).toHaveClass(/is-dimmed/);
  await nodeTitle(page, QA).focus();
  await expectOpacity(page, QA, 1);
  await noteChip(page, 'b1').focus();
  await expectOpacity(page, QA, DIMMED_OPACITY);
});

test('the description line shows the chip note summary and hides for a note without one', async ({
  page,
}) => {
  await openFixture(page, (project) => {
    project.cards.find((card) => card.id === 'u1').summary = DEV_DESCRIPTION;
  });
  await expect(description(page)).toBeHidden();
  await noteChip(page, 'u1').click();
  await expect(description(page)).toBeVisible();
  await expect(description(page)).toHaveText(DEV_DESCRIPTION);
  await expect(noteChip(page, 'u1')).toHaveAttribute(
    'aria-describedby',
    'timeline-group-description',
  );
  await expect(noteChip(page, 'u2')).not.toHaveAttribute('aria-describedby', /.+/);

  await noteChip(page, 'u2').click();
  await expect(description(page)).toBeHidden();
  await expect(noteChip(page, 'u2')).not.toHaveAttribute('aria-describedby', /.+/);
  await expect(noteChip(page, 'u1')).not.toHaveAttribute('aria-describedby', /.+/);

  await noteChip(page, 'u1').click();
  await expect(description(page)).toBeVisible();
  await kindChip(page, 'all').click();
  await expect(description(page)).toBeHidden();
});

test('the group description shows on its node and is hidden when empty', async ({ page }) => {
  await openFixture(page);
  await expect(node(page, DEV).locator('.timeline-group-summary')).toHaveText(DEV_DESCRIPTION);
  await expect(node(page, QA).locator('.timeline-group-summary')).toBeHidden();
});

test('renaming a group from its node title updates the node and keeps the highlight', async ({
  page,
}) => {
  await openFixture(page);
  await noteChip(page, 'u1').click();
  await nodeTitle(page, DEV).click();
  await page.locator('#group-name').fill('Engineering');
  await page.locator('[data-choice=save-group]').click();
  await expect(nodeTitle(page, DEV)).toHaveText('Engineering');
  await expect(nodeTitle(page, DEV)).toHaveAttribute('aria-label', /Engineering/);
  await expect(timelineView(page)).toBeVisible();
  await expectPressed(noteChip(page, 'u1'));
  await expectDimmed(page, without([DEV]));
  await expect(node(page, DEV).locator('.timeline-group-summary')).toHaveText(DEV_DESCRIPTION);
});

test('an arrow drawn from a note into a group adds a chip, and Undo removes it', async ({
  page,
}) => {
  await openFixture(page);
  await expect(noteChip(page, 'R')).toHaveCount(0);
  await showNoteBoard(page);
  await page.locator('.graph-card[data-id=R] .connector').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#connect-hint')).toBeVisible();
  await frame(page, QA).locator('.group-frame-handle').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#connect-hint')).toBeHidden();
  expect(await linkSourcesOf(page, QA)).toContain('R');

  await showTimeline(page);
  await expect(chips(page)).toHaveCount(7);
  await expect(noteChip(page, 'R').locator('.timeline-group-count')).toHaveText('1');
  // QA now has a chip, so Other shrinks from 3 to 2.
  await expect(kindChip(page, 'other').locator('.timeline-group-count')).toHaveText('2');
  await noteChip(page, 'R').click();
  await expectDimmed(page, without([QA]));

  await projectAction(page, 'undo');
  await expect(noteChip(page, 'R')).toHaveCount(0);
  await expect(chips(page)).toHaveCount(6);
  await expect(kindChip(page, 'other').locator('.timeline-group-count')).toHaveText('3');
  expect(await linkSourcesOf(page, QA)).not.toContain('R');
  // The highlighted chip vanished with the undo: nothing stays dimmed.
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);
});

test('ungrouping the highlighted group drops its chip and falls back to All', async ({ page }) => {
  await openFixture(page);
  await noteChip(page, 'u2').click();
  await expectDimmed(page, without([DEV]));
  await showNoteBoard(page);
  await frame(page, DEV).locator('[data-group-action=ungroup]').click();
  await expect(frame(page, DEV)).toHaveCount(0);
  await showTimeline(page);
  await expect(node(page, DEV)).toHaveCount(0);
  await expect(noteChip(page, 'u2')).toHaveCount(0);
  await expect(kindChip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.timeline-group-chip[aria-pressed=true]')).toHaveCount(1);
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);
  await expect(description(page)).toBeHidden();
  // The subgroup moves up one level and becomes its own node, still linked from u1.
  await expect(node(page, 'grp-dev-test')).toBeVisible();
  await expect(noteChip(page, 'u1')).toBeVisible();
});

test('highlight survives language and theme changes with translated labels', async ({ page }) => {
  await openFixture(page);
  await expect(kindChip(page, 'all')).toContainText('Tất cả');
  await expect(kindChip(page, 'other')).toContainText('Khác');
  await noteChip(page, 'u1').click();
  await locale(page, 'en');
  await expect(kindChip(page, 'all')).toContainText('All');
  await expect(kindChip(page, 'other')).toContainText('Other');
  // Group and note titles are user content and stay as written.
  await expect(noteChip(page, 'u1').locator('.timeline-group-name')).toHaveText('Reading list');
  await expect(nodeTitle(page, DEV)).toHaveText('Development');
  await expect(noteChip(page, 'u1')).toHaveAttribute(
    'aria-label',
    /Highlight the group linked from note Reading list, 1 group/,
  );
  await expect(toggle(page, DEV)).toContainText('7 notes');
  await expect(page.locator('.timeline-count')).toHaveText('Highlighting 1 of 6 groups');
  await expectPressed(noteChip(page, 'u1'));
  await expectDimmed(page, without([DEV]));
  await theme(page);
  await expectPressed(noteChip(page, 'u1'));
  await expectDimmed(page, without([DEV]));
  await locale(page, 'vi');
  await expect(page.locator('.timeline-count')).toContainText('Nổi bật');
});

test('reduced motion removes the dimming transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openFixture(page);
  await noteChip(page, 'u1').click();
  await expect(node(page, QA)).toHaveClass(/is-dimmed/);
  const transitions = await node(page, QA).evaluate((el) => {
    const style = window.getComputedStyle(el.querySelector('.timeline-card'));
    const durations = style.transitionDuration.split(',').map((value) => parseFloat(value));
    return style.transitionProperty.split(',').map((property, index) => ({
      property: property.trim(),
      seconds: durations[index % durations.length],
    }));
  });
  for (const { property, seconds } of transitions)
    if (property === 'opacity' || property === 'all') expect(seconds).toBe(0);
  await expectOpacity(page, QA, DIMMED_OPACITY);
});

test('a narrow window keeps the chip row inside the page without overflow or reflow', async ({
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
  await expect(noteChip(page, 'u1')).toBeVisible();
  // Selecting a chip (with a description line) must not reflow the toolbar, chips or strip.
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
  await noteChip(page, 'u1').click();
  await expectPressed(noteChip(page, 'u1'));
  expect(await layout()).toEqual(before);
  await noteChip(page, 'u2').click();
  expect(await layout()).toEqual(before);
});

test('the member count is a keyboard-reachable button that names the Note Board action', async ({
  page,
}) => {
  await openFixture(page);
  await expect(toggle(page, DEV)).toHaveAttribute(
    'aria-label',
    /Mở 7 note .*Development.*Note Board/,
  );
  await toggle(page, DEV).focus();
  await page.keyboard.press('Enter');
  await expect(timelineView(page)).not.toBeVisible();
  await expect.poll(() => selectedCardIds(page)).toHaveLength(7);
  await locale(page, 'en');
  await view(page, 'timeline');
  await expect(toggle(page, DEV)).toHaveAttribute(
    'aria-label',
    /Open the 7 notes of group Development/,
  );
});

test('a project without groups stays the legacy Timeline, even with Mind Map branches', async ({
  page,
}) => {
  await openFixture(page, (project) => {
    delete project.extensions['card-atlas:groups'];
  });
  await expect(page.locator('.timeline-groups')).toBeHidden();
  await expect(chips(page)).toHaveCount(0);
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);
  await expect(page.locator('#timeline-view li.timeline-group-node')).toHaveCount(0);
  await expect(
    page.locator('#timeline-view li.timeline-entry[data-card-id]').first(),
  ).toBeVisible();
  await expect(page.locator('.timeline-add')).toBeVisible();
  await expect(page.locator('.timeline-add-group')).toBeHidden();
});

// ---- Group Detail, ungroup confirmation and loose notes ----
const groupDetail = (page) => page.locator('#group-detail-panel');
const groupState = (page, id) =>
  page.evaluate(async (groupId) => {
    const { store } = await import('/assets/js/app.js');
    const groups = store.project.extensions['card-atlas:groups']?.groups || [];
    return { group: groups.find((g) => g.id === groupId) || null, undo: store.undoStack.length };
  }, id);
const openDetail = (page, id) => node(page, id).locator('button.timeline-open').click();
const modal = (page) => page.locator('#modal');
/** Writes one paragraph through the HTML source mode of the group Detail editor. */
async function writeInDetail(page, html) {
  await groupDetail(page).locator('[data-tab=edit]').click();
  await groupDetail(page).locator('[data-editor-mode=html]').click();
  await groupDetail(page).locator('[data-editor-source]').fill(html);
  await groupDetail(page).locator('[data-editor-mode=visual]').click();
}
/** At Home also sits above 02. Kitchen, so the outline survives ungrouping the bedroom group. */
const homeAboveKitchen = (project) =>
  project.relations.push({
    id: 'r-home-kitchen',
    source: 'H',
    target: 'c1',
    label: '',
    description: '',
    type: 'default',
    style: { color: '#64748b', line: 'solid', arrow: 'end' },
  });
const looseEntry = (page, id) =>
  page.locator(`#timeline-view li.timeline-entry[data-card-id="${id}"]`);

test('a group node opens its own Detail; Apply is one Undo and the reading view shows it', async ({
  page,
}) => {
  await openFixture(page);
  const before = await groupState(page, BEDROOM);
  await openDetail(page, BEDROOM);
  await expect(groupDetail(page)).toBeVisible();
  await expect(groupDetail(page).locator('#group-detail-title')).toHaveText('Bedroom Vocabulary');
  await expect(groupDetail(page).locator('.markdown .muted')).toBeVisible();
  await writeInDetail(page, '<h2>Words</h2><p>Pillow and blanket</p>');
  await groupDetail(page).locator('button[type=submit]').click();
  await expect(groupDetail(page)).not.toBeVisible();
  // Focus returns to the node's arrow, which was rebuilt by the commit.
  await expect(node(page, BEDROOM).locator('button.timeline-open')).toBeFocused();
  const after = await groupState(page, BEDROOM);
  expect(after.undo).toBe(before.undo + 1);
  expect(after.group.document.format).toBe('html-bs5');
  expect(JSON.stringify(after.group.document)).toContain('Pillow and blanket');
  await openDetail(page, BEDROOM);
  await expect(
    groupDetail(page).frameLocator('iframe.html-document-frame').locator('p'),
  ).toHaveText('Pillow and blanket');
  await page.keyboard.press('Escape');
  await expect(groupDetail(page)).not.toBeVisible();
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await groupState(page, BEDROOM)).group.document).toBeUndefined();
});

test('the group Detail guards its draft: Cancel keeps it, Discard drops it, Apply saves it', async ({
  page,
}) => {
  await openFixture(page);
  const before = await groupState(page, DEV);
  await openDetail(page, DEV);
  await writeInDetail(page, '<p>Unsaved note</p>');
  await page.keyboard.press('Escape');
  await expect(modal(page)).toBeVisible();
  await modal(page).locator('[data-choice=cancel]').click();
  await expect(groupDetail(page)).toBeVisible();
  await groupDetail(page).locator('#group-detail-title').focus();
  await groupDetail(page).locator('[data-group-detail=close]').click();
  await modal(page).locator('[data-choice=discard]').click();
  await expect(groupDetail(page)).not.toBeVisible();
  await expect(node(page, DEV).locator('button.timeline-open')).toBeFocused();
  expect(await groupState(page, DEV)).toEqual(before);
  await openDetail(page, DEV);
  await writeInDetail(page, '<p>Saved by the guard</p>');
  await groupDetail(page).locator('[data-group-detail=close]').click();
  await modal(page).locator('[data-choice=apply]').click();
  await expect(groupDetail(page)).not.toBeVisible();
  const after = await groupState(page, DEV);
  expect(after.undo).toBe(before.undo + 1);
  expect(JSON.stringify(after.group.document)).toContain('Saved by the guard');
});

test('the group Detail is translated and survives English', async ({ page }) => {
  await openFixture(page);
  await locale(page, 'en');
  await openDetail(page, KITCHEN);
  await expect(groupDetail(page).locator('[data-tab=edit]')).toHaveAttribute(
    'title',
    'Block editor',
  );
  await expect(groupDetail(page).locator('.markdown')).toContainText('No content yet');
  await expect(groupDetail(page).locator('[data-group-detail=close]')).toHaveAttribute(
    'title',
    'Close',
  );
});

test('the minus button asks first: No and Escape keep the group, Yes ungroups with one Undo', async ({
  page,
}) => {
  await openFixture(page);
  const remove = node(page, BEDROOM).locator('button.timeline-remove');
  await expect(remove).toHaveAttribute('aria-label', /Gỡ nhóm Bedroom Vocabulary/);
  const before = await groupState(page, BEDROOM);
  await remove.click();
  await expect(modal(page)).toBeVisible();
  await expect(modal(page)).toContainText('Bedroom Vocabulary');
  await modal(page).locator('[data-choice=cancel]').click();
  await expect(remove).toBeFocused();
  await remove.click();
  await page.keyboard.press('Escape');
  await expect(modal(page)).not.toBeVisible();
  await expect(remove).toBeFocused();
  expect(await groupState(page, BEDROOM)).toEqual(before);
  await remove.click();
  await modal(page).locator('[data-choice=remove]').click();
  await expect(node(page, BEDROOM)).toHaveCount(0);
  const after = await groupState(page, BEDROOM);
  expect(after.group).toBeNull();
  expect(after.undo).toBe(before.undo + 1);
  await page.keyboard.press('Control+z');
  await expect(node(page, BEDROOM)).toBeVisible();
  expect((await groupState(page, BEDROOM)).group).toEqual(before.group);
});

test('an unscheduled group row has the same Detail and ungroup controls', async ({ page }) => {
  await openFixture(page);
  const row = node(page, UNDATED);
  await row.locator('button.timeline-open').click();
  await expect(groupDetail(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(row.locator('button.timeline-open')).toBeFocused();
  await row.locator('button.timeline-remove').click();
  await modal(page).locator('[data-choice=remove]').click();
  await expect(node(page, UNDATED)).toHaveCount(0);
});

test('ungrouping shows its notes as loose cards under Other while the outline stays hidden', async ({
  page,
}) => {
  await openFixture(page, homeAboveKitchen);
  // Before: every note is in a group or outlines the project, so no plain note card shows.
  for (const id of ['H', 'b1', 'c1', 'v1', 'v2']) await expect(looseEntry(page, id)).toHaveCount(0);
  await node(page, BEDROOM).locator('button.timeline-remove').click();
  await modal(page).locator('[data-choice=remove]').click();
  await expect(node(page, BEDROOM)).toHaveCount(0);
  await expect(looseEntry(page, 'v1')).toBeVisible();
  await expect(looseEntry(page, 'v2')).toBeVisible();
  // At Home is above the Kitchen chip and 01. Bedroom is its child: both stay hidden.
  for (const id of ['H', 'b1', 'c1']) await expect(looseEntry(page, id)).toHaveCount(0);
  await expect(page.locator('#timeline-view').getByText('At Home')).toHaveCount(0);
  // Other now counts the unlinked groups and the two loose notes.
  await expect(kindChip(page, 'other').locator('.timeline-group-count')).toHaveText('5');
  await kindChip(page, 'other').click();
  await expect(looseEntry(page, 'v1')).not.toHaveClass(/is-dimmed/);
  for (const id of [DEV, KITCHEN]) await expect(node(page, id), id).toHaveClass(/is-dimmed/);
  for (const id of OTHER_GROUPS) await expect(node(page, id), id).not.toHaveClass(/is-dimmed/);
  await noteChip(page, 'c1').click();
  await expect(looseEntry(page, 'v1')).toHaveClass(/is-dimmed/);
  await expect(looseEntry(page, 'v2')).toHaveClass(/is-dimmed/);
  await kindChip(page, 'all').click();
  await expect(looseEntry(page, 'v1')).not.toHaveClass(/is-dimmed/);
  // A loose note is a normal note card: its title opens the shared editor.
  await looseEntry(page, 'v1').locator('button.timeline-title').click();
  await expect(page.locator('#card-overview-editor')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await expect(node(page, BEDROOM)).toBeVisible();
  await expect(looseEntry(page, 'v1')).toHaveCount(0);
});

test('a loose note found by search is revealed on the Timeline', async ({ page }) => {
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
  await expect(looseEntry(page, 'free')).toBeVisible();
  await expect(looseEntry(page, 'free').locator('button.timeline-title')).toHaveText('Free note');
  await expect(page.locator('.timeline-count')).toContainText('1 note');
});
