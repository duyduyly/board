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
// Outermost groups are the nodes; the Review subgroup is not one. Chips are the notes that link into groups.
const PHASE_NODES = {
  'ta-g-phase-1': 'Giai đoạn 1 · Nền tảng',
  'ta-g-phase-2': 'Giai đoạn 2 · Thực hành',
  'ta-g-phase-3': 'Giai đoạn 3 · Dự án cuối',
};
const LATER_CHIP = 'Ý tưởng mở rộng';

const frames = (page) => page.locator('.group-frame[data-group-id]');
const groupArrows = (page) => page.locator('.group-links path[data-link-id]');
const chips = (page) => page.locator('.timeline-groups button.timeline-group-chip');
const groupNode = (page, id) => page.locator(`#timeline-view li[data-group-id="${id}"]`);
const scope = (page) => page.locator('#board-scope');
const openNodeBoard = async (page, groupId, cardId) => {
  // The member count opens the group's notes on Note Board; the node board opens from the note there.
  await groupNode(page, groupId).locator('[data-timeline-action="group-open"]').click();
  await expect(page.locator('#timeline-view')).not.toBeVisible();
  await page.locator(`.graph-card[data-id="${cardId}"] .card-board-badge`).click();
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

test('timeline atlas opens on Timeline with group nodes and note chips that dim and clear', async ({
  page,
}) => {
  await openTimelineAtlas(page);
  await expect(page.locator('.timeline-intro')).toContainText(TIMELINE_TITLE);
  await expect(page.locator('.timeline-groups')).toBeVisible();
  for (const [id, title] of Object.entries(PHASE_NODES))
    await expect(groupNode(page, id).locator('.timeline-group-title')).toContainText(title);
  await expect(page.locator('#timeline-view li[data-group-id]')).toHaveCount(3);
  await expect(groupNode(page, 'ta-g-review')).toHaveCount(0);
  await expect(chips(page)).toHaveCount(3); // All + the "Ý tưởng mở rộng" note chip + Other
  const all = page.locator('button.timeline-group-chip[data-timeline-group-kind="all"]');
  const later = page.locator('button.timeline-group-chip[data-timeline-group-kind="note"]');
  const other = page.locator('button.timeline-group-chip[data-timeline-group-kind="other"]');
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(later).toContainText(LATER_CHIP);
  await expect(other).toBeVisible();
  await later.click();
  await expect(later).toHaveAttribute('aria-pressed', 'true');
  await expect(groupNode(page, 'ta-g-phase-1')).toHaveClass(/is-dimmed/);
  await expect(groupNode(page, 'ta-g-phase-2')).toHaveClass(/is-dimmed/);
  await expect(groupNode(page, 'ta-g-phase-3')).not.toHaveClass(/is-dimmed/);
  await later.click();
  await expect(later).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);
  await other.click();
  await expect(groupNode(page, 'ta-g-phase-3')).toHaveClass(/is-dimmed/);
  await expect(groupNode(page, 'ta-g-phase-1')).not.toHaveClass(/is-dimmed/);
  await all.click();
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);
});

test('node board of "Thiết kế API" shows in Mind Map without a Convert dialog', async ({
  page,
}) => {
  await openTimelineAtlas(page);
  await openNodeBoard(page, 'ta-g-phase-2', 'ta-p2-api');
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

  await openNodeBoard(page, 'ta-g-phase-3', 'ta-p3-docs');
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
