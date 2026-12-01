import { test, expect } from '@playwright/test';
import { locale, theme, openSearch } from './ui-driver.mjs';

const TILES = {
  howto: [
    'Cách dùng Card Atlas · Bản đồ thực hành tốt',
    'How to use Card Atlas · Best-practice map',
  ],
  'learn-topic': ['Học một chủ đề · Mind Map', 'Learn a topic · Mind Map'],
  'learn-topic-blank': ['Mẫu trống · Học một chủ đề', 'Blank · Learn a topic'],
  'project-plan': ['Kế hoạch dự án · Timeline theo giai đoạn', 'Project plan · Timeline by phase'],
  'project-plan-blank': ['Mẫu trống · Kế hoạch dự án', 'Blank · Project plan'],
  'notes-journal': ['Ghi chép & nhật ký · Note Board', 'Notes & journal · Note Board'],
  'notes-journal-blank': ['Mẫu trống · Ghi chép & nhật ký', 'Blank · Notes & journal'],
  'system-architecture': [
    'Kiến trúc hệ thống · Thành phần và luồng gọi',
    'System architecture · Components and calls',
  ],
  'system-architecture-blank': ['Mẫu trống · Kiến trúc hệ thống', 'Blank · System architecture'],
};
const MIND_ROOTS = {
  howto: ['ht-root', 'Cách dùng Card Atlas'],
  'learn-topic': ['lt-root', 'Học Git cơ bản'],
  'learn-topic-blank': ['ltb-root', '[Chủ đề bạn đang học]'],
};
// Outermost groups are the Timeline nodes; only a note linking into a group is a chip.
const PLAN_NODES = [
  ['pp-g-discover', 'Giai đoạn 1 · Khảo sát'],
  ['pp-g-build', 'Giai đoạn 2 · Xây dựng'],
  ['pp-g-launch', 'Giai đoạn 3 · Ra mắt'],
];
const BLANK_NODES = [
  ['ppb-g-1', '[Giai đoạn 1]'],
  ['ppb-g-2', '[Giai đoạn 2]'],
  ['ppb-g-3', '[Giai đoạn 3]'],
];

const tile = (page, id) => page.locator(`[data-template="${id}"]`);
const frames = (page) => page.locator('.group-frame[data-group-id]');
const groupArrows = (page) => page.locator('.group-links path[data-link-id]');
const noteChips = (page) =>
  page.locator('button.timeline-group-chip[data-timeline-group-kind="note"]');
const allChips = (page) => page.locator('.timeline-groups button.timeline-group-chip');
const scope = (page) => page.locator('#board-scope');
const groupNode = (page, id) => page.locator(`#timeline-view li[data-group-id="${id}"]`);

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

async function openTile(page, id) {
  await page.goto('/');
  await tile(page, id).click();
}
async function openTimelineTile(page, id) {
  await openTile(page, id);
  await expect(page.locator('#timeline-view')).toBeVisible();
}
async function openBoardOf(page, groupId, cardId) {
  const unscheduled = page.locator('details.timeline-unscheduled');
  if (
    (await unscheduled.locator('summary').isVisible()) &&
    !(await unscheduled.evaluate((el) => el.open))
  )
    await unscheduled.locator('summary').click();
  // The member count opens the group's notes on Note Board; the node board opens from the note there.
  await groupNode(page, groupId).locator('[data-timeline-action="group-open"]').click();
  await expect(page.locator('#timeline-view')).not.toBeVisible();
  await page.locator(`.graph-card[data-id="${cardId}"] .card-board-badge`).click();
  await expect(scope(page)).toBeVisible();
}

test('all nine tiles show vi then en labels', async ({ page }) => {
  await page.goto('/');
  for (const [id, [vi]] of Object.entries(TILES)) await expect(tile(page, id)).toContainText(vi);
  await locale(page, 'en');
  for (const [id, [, en]] of Object.entries(TILES)) await expect(tile(page, id)).toContainText(en);
});

for (const [id, [rootId, title]] of Object.entries(MIND_ROOTS)) {
  test(`${id} opens in Mind Map with its root`, async ({ page }) => {
    await openTile(page, id);
    await expect(page.locator('[data-map-view="mind"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#timeline-view')).not.toBeVisible();
    await expect(page.locator(`.graph-card[data-id="${rootId}"]`)).toContainText(title);
  });
}

test('project-plan opens on the Timeline, the risks chip lights its group and the design board opens', async ({
  page,
}) => {
  await openTimelineTile(page, 'project-plan');
  await expect(page.locator('.timeline-intro')).toContainText('Ra mắt website cửa hàng');
  await expect(allChips(page)).toHaveCount(3); // All + the "Rủi ro ra mắt" note chip + Other
  await expect(noteChips(page)).toHaveCount(1);
  await expect(noteChips(page).first()).toContainText('Rủi ro ra mắt');
  for (const [id, name] of PLAN_NODES)
    await expect(groupNode(page, id).locator('.timeline-group-title')).toContainText(name);
  await expect(
    page.locator('button.timeline-group-chip[data-timeline-group-kind="all"]'),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.locator('button.timeline-group-chip[data-timeline-group-kind="other"]'),
  ).toBeVisible();

  await noteChips(page).first().click();
  await expect(noteChips(page).first()).toHaveAttribute('aria-pressed', 'true');
  await expect(groupNode(page, 'pp-g-discover')).toHaveClass(/is-dimmed/);
  await expect(groupNode(page, 'pp-g-build')).toHaveClass(/is-dimmed/);
  await expect(groupNode(page, 'pp-g-launch')).not.toHaveClass(/is-dimmed/);
  await noteChips(page).first().click();
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);

  await openBoardOf(page, 'pp-g-build', 'pp-design');
  await expect(scope(page).locator('.board-scope-title')).toHaveText('Thiết kế giao diện');
  await expect(page.locator('.graph-card')).toHaveCount(3);
  await scope(page).locator('[data-scope-action=timeline]').click();
  await expect(page.locator('#timeline-view')).toBeVisible();
});

test('project-plan-blank opens on the Timeline with placeholders and a 2-note board', async ({
  page,
}) => {
  await openTimelineTile(page, 'project-plan-blank');
  await expect(page.locator('.timeline-intro')).toContainText('[Tên dự án]');
  // No note links into a group, so there are no chips to filter by.
  await expect(allChips(page)).toHaveCount(0);
  for (const [id, name] of BLANK_NODES)
    await expect(groupNode(page, id).locator('.timeline-group-title')).toContainText(name);
  await openBoardOf(page, 'ppb-g-2', 'ppb-2-1');
  await expect(page.locator('.graph-card')).toHaveCount(2);
  await scope(page).locator('[data-scope-action=timeline]').click();
  await expect(page.locator('#timeline-view')).toBeVisible();
});

test('notes-journal shows four group frames and a pinned note', async ({ page }) => {
  await openTile(page, 'notes-journal');
  await page.locator('[data-action=fit]').click();
  await expect(frames(page)).toHaveCount(4);
  await expect(page.locator('.graph-card[data-id="nj-rules"]')).toHaveClass(/pinned-card/);
});

test('notes-journal-blank shows four group frames', async ({ page }) => {
  await openTile(page, 'notes-journal-blank');
  await page.locator('[data-action=fit]').click();
  await expect(frames(page)).toHaveCount(4);
});

test('system-architecture shows nested frames and two group arrows', async ({ page }) => {
  await openTile(page, 'system-architecture');
  await page.locator('[data-action=fit]').click();
  expect(await frames(page).count()).toBeGreaterThanOrEqual(6);
  await expect(groupArrows(page)).toHaveCount(2);
});

test('system-architecture-blank shows its frames and one group arrow', async ({ page }) => {
  await openTile(page, 'system-architecture-blank');
  await page.locator('[data-action=fit]').click();
  await expect(frames(page)).toHaveCount(5);
  await expect(groupArrows(page)).toHaveCount(1);
});

test('card search for "[" finds the blank placeholders', async ({ page }) => {
  await openTile(page, 'notes-journal-blank');
  await openSearch(page);
  await page.locator('#search').fill('[');
  await expect(page.locator('.card-row')).toHaveCount(5);
});

test('scenario tiles render in light and dark themes without errors', async ({ page }) => {
  await openTile(page, 'system-architecture');
  const root = page.locator('html');
  const before = await root.getAttribute('data-theme');
  await theme(page);
  await expect(root).not.toHaveAttribute('data-theme', before ?? '');
  await page.locator('[data-action=fit]').click();
  expect(await frames(page).count()).toBeGreaterThanOrEqual(6);
  await theme(page);
  await expect(frames(page).first()).toBeVisible();
});
