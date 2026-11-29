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
const PLAN_CHIPS = ['Giai đoạn 1 · Khảo sát', 'Giai đoạn 2 · Xây dựng', 'Giai đoạn 3 · Ra mắt'];
const BLANK_CHIPS = ['[Giai đoạn 1]', '[Giai đoạn 2]', '[Giai đoạn 3]'];

const tile = (page, id) => page.locator(`[data-template="${id}"]`);
const frames = (page) => page.locator('.group-frame[data-group-id]');
const groupArrows = (page) => page.locator('.group-links path[data-link-id]');
const groupChips = (page) => page.locator('button.timeline-group-chip[data-timeline-group]');
const allChips = (page) => page.locator('.timeline-groups button.timeline-group-chip');
const scope = (page) => page.locator('#board-scope');
const row = (page, id) =>
  page.locator(
    `#timeline-view li.timeline-entry[data-card-id="${id}"], #timeline-view details.timeline-unscheduled li[data-card-id="${id}"]`,
  );
const entry = (page, id) => page.locator(`#timeline-view li.timeline-entry[data-card-id="${id}"]`);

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
async function openBoardOf(page, id) {
  const unscheduled = page.locator('details.timeline-unscheduled');
  if ((await unscheduled.count()) && !(await unscheduled.evaluate((el) => el.open)))
    await unscheduled.locator('summary').click();
  await row(page, id).locator('[data-timeline-action="board-open"]').first().click();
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

test('project-plan opens on the Timeline, chips light members and the design board opens', async ({
  page,
}) => {
  await openTimelineTile(page, 'project-plan');
  await expect(page.locator('.timeline-intro')).toContainText('Ra mắt website cửa hàng');
  await expect(allChips(page)).toHaveCount(5); // All + 3 groups + Ungrouped
  await expect(groupChips(page)).toHaveCount(3);
  for (const [i, name] of PLAN_CHIPS.entries())
    await expect(groupChips(page).nth(i)).toContainText(name);
  await expect(
    page.locator('button.timeline-group-chip[data-timeline-group-kind="all"]'),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.locator('button.timeline-group-chip[data-timeline-group-kind="ungrouped"]'),
  ).toBeVisible();

  await groupChips(page).nth(1).click();
  await expect(groupChips(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(entry(page, 'pp-kickoff')).toHaveClass(/is-dimmed/);
  await expect(entry(page, 'pp-build')).not.toHaveClass(/is-dimmed/);
  await expect(entry(page, 'pp-payment')).not.toHaveClass(/is-dimmed/);
  await groupChips(page).nth(1).click();
  await expect(page.locator('#timeline-view .is-dimmed')).toHaveCount(0);

  await openBoardOf(page, 'pp-design');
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
  await expect(groupChips(page)).toHaveCount(3);
  for (const [i, name] of BLANK_CHIPS.entries())
    await expect(groupChips(page).nth(i)).toContainText(name);
  await openBoardOf(page, 'ppb-2-1');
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
