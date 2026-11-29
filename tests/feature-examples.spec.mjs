import { test, expect } from '@playwright/test';
import { locale, view } from './ui-driver.mjs';

const TIMELINE_TILE = '[data-template="timeline-atlas"]';
const GROUP_TILE = '[data-template="group-atlas"]';
const TILE_LABELS = {
  vi: {
    timeline: 'Tham quan · Timeline đầy đủ: nhóm, board con, Mind Map',
    group: 'Tham quan · Nhóm lồng nhau: mô tả và mũi tên nhóm',
  },
  en: {
    timeline: 'Tour · Full Timeline: groups, node boards, Mind Map',
    group: 'Tour · Nested groups: descriptions and group arrows',
  },
};
const TIMELINE_TITLE = 'Lộ trình học Kiến trúc phần mềm';
const PHASE_CHIPS = [
  'Giai đoạn 1 · Nền tảng',
  'Giai đoạn 2 · Thực hành',
  'Giai đoạn 3 · Dự án cuối',
]; // outermost groups only; the Review subgroup has no chip

const frames = (page) => page.locator('.group-frame[data-group-id]');
const groupArrows = (page) => page.locator('.group-links path[data-link-id]');
const chips = (page) => page.locator('.timeline-groups button.timeline-group-chip');
const scope = (page) => page.locator('#board-scope');
const entry = (page, id) => page.locator(`#timeline-view li.timeline-entry[data-card-id="${id}"]`);
const openNodeBoard = async (page, id) => {
  await entry(page, id).locator('[data-timeline-action="board-open"]').first().click();
  await expect(scope(page)).toBeVisible();
};

let errors;
let foreignRequests;
test.beforeEach(async ({ page, baseURL }) => {
  errors = [];
  foreignRequests = [];
  const origin = new URL(baseURL).origin;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== origin)
      foreignRequests.push(r.url());
  });
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(foreignRequests).toEqual([]);
});

async function openTimelineAtlas(page) {
  await page.goto('/');
  await page.locator(TIMELINE_TILE).click();
  await expect(page.locator('#timeline-view')).toBeVisible();
}

test('both new gallery tiles show vi then en labels', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(TIMELINE_TILE)).toContainText(TILE_LABELS.vi.timeline);
  await expect(page.locator(GROUP_TILE)).toContainText(TILE_LABELS.vi.group);
  await locale(page, 'en');
  await expect(page.locator(TIMELINE_TILE)).toContainText(TILE_LABELS.en.timeline);
  await expect(page.locator(GROUP_TILE)).toContainText(TILE_LABELS.en.group);
});

test('timeline atlas opens on Timeline with group chips that dim and clear', async ({ page }) => {
  await openTimelineAtlas(page);
  await expect(page.locator('.timeline-intro')).toContainText(TIMELINE_TITLE);
  await expect(page.locator('.timeline-groups')).toBeVisible();
  await expect(chips(page)).toHaveCount(PHASE_CHIPS.length + 2); // All + groups + Ungrouped
  const phaseChips = page.locator('button.timeline-group-chip[data-timeline-group]');
  await expect(phaseChips).toHaveCount(PHASE_CHIPS.length);
  for (const [i, title] of PHASE_CHIPS.entries())
    await expect(phaseChips.nth(i)).toContainText(title);
  const all = page.locator('button.timeline-group-chip[data-timeline-group-kind="all"]');
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.locator('button.timeline-group-chip[data-timeline-group-kind="ungrouped"]'),
  ).toBeVisible();
  const phase = phaseChips.first();
  await phase.click();
  await expect(phase).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#timeline-view .is-dimmed').first()).toBeVisible();
  await phase.click();
  await expect(phase).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);
});

test('node board of "Thiết kế API" shows in Mind Map without a Convert dialog', async ({
  page,
}) => {
  await openTimelineAtlas(page);
  await openNodeBoard(page, 'ta-p2-api');
  await expect(scope(page).locator('.board-scope-title')).toHaveText('Thiết kế API');
  await view(page, 'mind');
  await expect(page.locator('#mind-convert-root')).toHaveCount(0);
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('.graph-card[data-id="ta-p2-api-root"]')).toBeVisible();
  await scope(page).locator('[data-scope-action=timeline]').click();
  await expect(page.locator('#timeline-view')).toBeVisible();
});

test('View all shows two board frames and the docs board has group frames and an arrow', async ({
  page,
}) => {
  await openTimelineAtlas(page);
  await page.locator('.timeline-overview[data-timeline-action=overview]').click();
  await expect(page.locator('#canvas-region')).toHaveClass(/board-overview/);
  await expect(page.locator('section.board-frame')).toHaveCount(2);
  await scope(page).locator('[data-scope-action=timeline]').click();
  await expect(page.locator('#timeline-view')).toBeVisible();

  await openNodeBoard(page, 'ta-p3-docs');
  await page.locator('[data-action=fit]').click();
  await expect(frames(page)).toHaveCount(2);
  await expect(groupArrows(page)).toHaveCount(1);
});

test('group atlas shows nested frames, group arrows and a description', async ({ page }) => {
  await page.goto('/');
  await page.locator(GROUP_TILE).click();
  await page.locator('[data-action=fit]').click();
  await expect(frames(page)).toHaveCount(5);
  await expect(groupArrows(page)).toHaveCount(2);
  await expect(page.locator('.group-frame-description:visible').first()).toBeVisible();
});
