import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { projectAction } from './ui-driver.mjs';

// Header search (E078) navigation: choosing a result keeps the E067 board scope, E068 overview and
// E077 Timeline group-mode rules, and never bypasses the draft guard (CA-UX-01).
const fixture = (name) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const MIND = fixture('mind-map.json');
const BOARDS = fixture('timeline-boards-project.json');
const GROUPS = fixture('timeline-groups.json');
const LEGACY = fixture('timeline-project.json');

const card = (page, id) => page.locator(`.graph-card[data-id="${id}"]`);
const option = (page, id) => page.locator(`#card-list .card-row[data-card-id="${id}"]`);
const scope = (page) => page.locator('#board-scope');
const detail = (page) => page.locator('#detail-panel');
const timelineView = (page) => page.locator('#timeline-view');
const mapViewPressed = (page, name) =>
  expect(page.locator(`[data-map-view="${name}"]`)).toHaveAttribute('aria-pressed', 'true');

async function openProject(page, text, name = 'project.json') {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  const apply = page.locator('[data-choice=apply]');
  if (await apply.isVisible({ timeout: 1500 }).catch(() => false)) await apply.click();
}

/** Opens the results panel through whichever header control is visible at this width. */
async function openSearch(page) {
  if (await page.locator('#search-results').isVisible()) return;
  const field = page.locator('#search');
  if (await field.isVisible()) await field.click();
  else await page.locator('[data-action=search]').click();
  await expect(page.locator('#search-results')).toBeVisible();
}

async function searchFor(page, query) {
  await openSearch(page);
  await page.locator('#search').fill(query);
}

async function choose(page, id) {
  await expect(option(page, id)).toBeVisible();
  await option(page, id).click();
}

async function closeDetail(page) {
  await page.locator('[data-action=close]').click();
  await expect(detail(page)).not.toBeVisible();
}

test.describe('Header search navigation', () => {
  test('Mind Map result inside a collapsed branch is revealed and selected', async ({ page }) => {
    await openProject(page, MIND);
    await page.locator('[data-map-view=mind]').click();
    await mapViewPressed(page, 'mind');
    await expect(card(page, 'english-answers')).toBeVisible();
    await card(page, 'english-mistakes').locator('.branch-toggle').click();
    await expect(card(page, 'english-answers')).toBeHidden();

    await searchFor(page, 'Đáp án');
    await choose(page, 'english-answers');
    await expect(detail(page)).toBeVisible();
    await expect(card(page, 'english-answers')).toHaveClass(/selected/);
    await expect(page.locator('#search-results')).not.toBeVisible();
    await mapViewPressed(page, 'mind');
    // Closing Detail returns focus to the chosen card, so canvas keys work again (CA-UX-05).
    await closeDetail(page);
    await expect(card(page, 'english-answers')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('.graph-card.selected')).toHaveCount(0);
  });

  test('node board child enters its board; a root note leaves it (E067)', async ({ page }) => {
    await openProject(page, BOARDS);
    await expect(timelineView(page)).toBeVisible();
    await expect(scope(page)).toBeHidden();

    await searchFor(page, 'B child 1');
    await choose(page, 'b-child-1');
    await expect(detail(page)).toBeVisible();
    await expect(scope(page)).toBeVisible();
    await expect(scope(page).locator('button.board-scope-title')).toHaveText('Node B');
    await expect(card(page, 'b-child-1')).toHaveClass(/selected/);
    await closeDetail(page);

    await searchFor(page, 'Node D');
    await choose(page, 'node-d');
    await expect(detail(page)).toBeVisible();
    await expect(scope(page)).toBeHidden();
    await expect(card(page, 'node-d')).toHaveClass(/selected/);
  });

  test('View all keeps the overview mode (E068)', async ({ page }) => {
    await openProject(page, BOARDS);
    await page.locator('.timeline-overview[data-timeline-action=overview]').click();
    await expect(page.locator('#canvas-region')).toHaveClass(/board-overview/);

    await searchFor(page, 'B child 2');
    await choose(page, 'b-child-2');
    await expect(card(page, 'b-child-2')).toHaveClass(/selected/);
    await expect(page.locator('#canvas-region')).toHaveClass(/board-overview/);
    await expect(scope(page).locator('.board-scope-overview-title')).toBeVisible();
  });

  test('grouped Timeline: a member reveals its node title, a structural note goes to Note Board (E077)', async ({
    page,
  }) => {
    await openProject(page, GROUPS, 'timeline-groups.json');
    await expect(timelineView(page)).toBeVisible();

    await searchFor(page, 'pillow');
    await choose(page, 'v2');
    await expect(detail(page)).toBeVisible();
    await expect(timelineView(page)).toBeVisible();
    await closeDetail(page);
    const title = timelineView(page).locator(
      '[data-group-id="grp-bedroom"] button.timeline-group-title',
    );
    await expect(title).toBeInViewport();
    await expect(title).toBeFocused();

    await searchFor(page, 'Software Engineering Learning');
    await choose(page, 'R');
    await expect(detail(page)).toBeVisible();
    await mapViewPressed(page, 'card');
    await expect(timelineView(page)).not.toBeVisible();
    await expect(card(page, 'R')).toHaveClass(/selected/);
  });

  test('legacy Timeline reveals the chosen dated entry', async ({ page }) => {
    await openProject(page, LEGACY, 'timeline.json');
    await expect(timelineView(page)).toBeVisible();
    const entry = timelineView(page).locator('li.timeline-entry[data-card-id="task-07"]');

    await searchFor(page, 'Task 07');
    await choose(page, 'task-07');
    await expect(detail(page)).toBeVisible();
    await closeDetail(page);
    await expect(timelineView(page)).toBeVisible();
    await expect(entry).toBeInViewport();
    await expect(
      entry.locator('[data-timeline-field="title"][data-timeline-action="edit"]'),
    ).toBeFocused();
  });

  test('a dirty Format draft keeps the selection on Cancel; Discard closes the dock and a repeat navigates', async ({
    page,
  }) => {
    await page.goto('/?examples=all');
    await page.locator('[data-template=personal]').click();
    await projectAction(page, 'inspector');
    await expect(page.locator('#format-inspector')).toBeVisible();
    await page.locator('#inspector-global [name=typography]').check();
    await expect(page.locator('.bulk-typography-settings')).toBeVisible();

    // A pointer click outside the dock asks about the draft first and does not open the panel.
    const field = page.locator('#search');
    await ((await field.isVisible()) ? field : page.locator('[data-action=search]')).click();
    await expect(page.locator('#modal')).toBeVisible();
    await page.locator('#modal [data-choice=cancel]').click();
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect(page.locator('#search-results')).not.toBeVisible();
    await expect(page.locator('#inspector-global [name=typography]')).toBeChecked();

    // Keyboard path: choosing a result asks too; Cancel keeps the draft and stays put.
    await field.focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#search-results')).toBeVisible();
    const active = page.locator('#card-list [role=option][aria-selected=true]').first();
    const id = await active.getAttribute('data-card-id');
    await page.keyboard.press('Enter');
    await expect(page.locator('#modal')).toBeVisible();
    await page.locator('#modal [data-choice=cancel]').click();
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect(detail(page)).not.toBeVisible();
    await expect(page.locator('#format-inspector')).toBeVisible();
    await expect(page.locator('#inspector-global [name=typography]')).toBeChecked();

    // Discard resolves the draft; the consumed choice is not replayed, the user repeats it.
    await field.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('#modal')).toBeVisible();
    await page.locator('#modal [data-choice=discard]').click();
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect(page.locator('#format-inspector')).not.toBeVisible();
    await expect(detail(page)).not.toBeVisible();

    await searchFor(page, '');
    await choose(page, id);
    await expect(detail(page)).toBeVisible();
    await expect(card(page, id)).toHaveClass(/selected/);
  });
});
