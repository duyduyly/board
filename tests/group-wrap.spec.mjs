import { test, expect } from '@playwright/test';
import { projectAction, locale } from './ui-driver.mjs';

const GROUPS = 'card-atlas:groups';
const card = (id, x, y) => ({ id, title: id.toUpperCase(), content: '', position: { x, y } });
const WRAP_HINT_2 = 'Gộp 2 nhóm đang chọn (và các note cùng cấp) vào một nhóm cha mới';
const WRAP_HINT_1 = 'Gộp 1 nhóm đang chọn (và các note cùng cấp) vào một nhóm cha mới';
const PARTIAL = 'Chỉ gộp được nhóm khi chọn đủ mọi note của nhóm, kể cả nhóm con.';
const LEVEL =
  'Các nhóm và note đang chọn phải cùng cấp: cùng nằm trong một nhóm, hoặc cùng ở ngoài mọi nhóm.';
const TOO_DEEP = 'Không gộp được: nhóm sẽ lồng quá 3 cấp.';
const UNDO_TOAST = 'Đã gộp thành nhóm cha. Bấm Hoàn tác để tách lại.';

const FLAT = {
  cards: [
    card('a', 0, 0),
    card('b', 300, 0),
    card('c', 0, 450),
    card('d', 300, 450),
    card('e', 0, 900),
  ],
  groups: [
    { id: 'g1', title: 'Left', cardIds: ['a', 'b'] },
    { id: 'g2', title: 'Right', cardIds: ['c', 'd'] },
  ],
};
// Inside parent P: two subgroups and a note directly in P; p2 stays outside the selection.
const NESTED = {
  cards: [card('p1', 0, 0), card('p2', 300, 0), card('x1', 0, 450), card('y1', 300, 450)],
  groups: [
    { id: 'P', title: 'Parent', cardIds: ['p1', 'p2'] },
    { id: 's1', title: 'Sub one', cardIds: ['x1'], parentId: 'P' },
    { id: 's2', title: 'Sub two', cardIds: ['y1'], parentId: 'P' },
  ],
};
const MIXED = {
  cards: [
    card('a', 0, 0),
    card('b', 300, 0),
    card('t1', 0, 450),
    card('c', 300, 450),
    card('a1', 0, 900),
    card('b1', 300, 900),
    card('c1', 600, 900),
  ],
  groups: [
    { id: 'g1', title: 'Flat', cardIds: ['a', 'b'] },
    { id: 'T', title: 'Top', cardIds: ['t1'] },
    { id: 'h', title: 'Under top', cardIds: ['c'], parentId: 'T' },
    { id: 'A', title: 'Level A', cardIds: ['a1'] },
    { id: 'B', title: 'Level B', cardIds: ['b1'], parentId: 'A' },
    { id: 'C', title: 'Level C', cardIds: ['c1'], parentId: 'B' },
  ],
};

async function load(page, { cards, groups }) {
  const project = {
    version: '1.0',
    metadata: { title: 'Wrap groups' },
    cards,
    relations: [],
    extensions: { [GROUPS]: { groups } },
  };
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'wrap.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page.locator('[data-choice=apply]').click();
  await page.locator('[data-action=fit]').click();
  await expect(page.locator('.group-frame')).toHaveCount(groups.length);
}

const groupsOf = (page) =>
  page.evaluate(async () => {
    const { store } = await import('/assets/js/app.js');
    return structuredClone(store.project.extensions['card-atlas:groups']?.groups ?? []);
  });
const node = (page, id) => page.locator('.graph-card[data-id=' + id + ']');
const wrapButton = (page) => page.locator('[data-action=group-create]');

async function pick(page, ids) {
  await node(page, ids[0]).click();
  for (const id of ids.slice(1)) await node(page, id).click({ modifiers: ['Shift'] });
  await expect(page.locator('.graph-card.selected')).toHaveCount(ids.length);
}

// Shift+drag on empty canvas around everything currently on the board.
async function marqueeAll(page) {
  const box = await page.locator('#canvas-region').boundingBox();
  await page.keyboard.down('Shift');
  await page.mouse.move(box.x + 4, box.y + 4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 4, box.y + box.height - 4, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
}

async function expectWrapReady(page, count) {
  const button = wrapButton(page);
  await expect(button).toBeEnabled();
  await expect(button).toHaveText('Gộp thành nhóm cha');
  await expect(button).toHaveAttribute('title', count === 1 ? WRAP_HINT_1 : WRAP_HINT_2);
}

test('marquee over two groups and a loose note wraps them; Cancel keeps the wrap and Undo restores', async ({
  page,
}) => {
  await load(page, FLAT);
  const original = await groupsOf(page);
  await marqueeAll(page);
  await expect(page.locator('.graph-card.selected')).toHaveCount(5);
  await expectWrapReady(page, 2);
  await wrapButton(page).click();
  const name = page.locator('#group-name');
  await expect(name).toHaveValue('Nhóm mới');
  await expect(name).toBeFocused();
  await page.keyboard.type('Wrapper');
  await expect(name).toHaveValue('Wrapper');
  await page.locator('[data-choice=cancel]').click();
  await expect(page.locator('#toast')).toHaveText(UNDO_TOAST);
  const groups = await groupsOf(page);
  const wrapper = groups.find((g) => !original.some((o) => o.id === g.id));
  expect(wrapper.title).toBe('Nhóm mới');
  expect(wrapper.cardIds).toEqual(['e']);
  expect(wrapper.parentId).toBeUndefined();
  for (const id of ['g1', 'g2'])
    expect(groups.find((g) => g.id === id).parentId, id).toBe(wrapper.id);
  await expect(page.locator('.group-frame')).toHaveCount(3);
  await projectAction(page, 'undo');
  expect(await groupsOf(page)).toEqual(original);
  await expect(page.locator('.group-frame')).toHaveCount(2);
});

test('naming the wrapper is a second Undo step', async ({ page }) => {
  await load(page, FLAT);
  const original = await groupsOf(page);
  await marqueeAll(page);
  await wrapButton(page).click();
  await page.keyboard.type('Roadmap');
  await page.locator('[data-choice=save-group]').click();
  await expect(page.locator('#group-name')).toBeHidden();
  const named = (await groupsOf(page)).find((g) => g.title === 'Roadmap');
  expect(named.cardIds).toEqual(['e']);
  await projectAction(page, 'undo');
  const afterFirst = await groupsOf(page);
  expect(afterFirst.find((g) => g.id === named.id).title).toBe('Nhóm mới');
  await projectAction(page, 'undo');
  expect(await groupsOf(page)).toEqual(original);
});

test('wrapping inside a parent nests the new group there and leaves unselected notes alone', async ({
  page,
}) => {
  await load(page, NESTED);
  await pick(page, ['x1', 'y1', 'p1']);
  await expectWrapReady(page, 2);
  await wrapButton(page).click();
  await page.locator('[data-choice=cancel]').click();
  const groups = await groupsOf(page);
  const wrapper = groups.find((g) => !['P', 's1', 's2'].includes(g.id));
  expect(wrapper.parentId).toBe('P');
  expect(wrapper.cardIds).toEqual(['p1']);
  expect(groups.find((g) => g.id === 'P').cardIds).toEqual(['p2']);
  for (const id of ['s1', 's2']) expect(groups.find((g) => g.id === id).parentId).toBe(wrapper.id);
  const outer = await page.locator('.group-frame[data-group-id=P]').boundingBox();
  const mid = await page.locator('.group-frame[data-group-id=' + wrapper.id + ']').boundingBox();
  const inner = await page.locator('.group-frame[data-group-id=s1]').boundingBox();
  const holds = (a, b) =>
    a.x <= b.x && a.y <= b.y && a.x + a.width >= b.x + b.width && a.y + a.height >= b.y + b.height;
  expect(holds(outer, mid)).toBe(true);
  expect(holds(mid, inner)).toBe(true);
});

test('one whole flat group gets a parent above it', async ({ page }) => {
  await load(page, FLAT);
  await pick(page, ['a', 'b']);
  await expectWrapReady(page, 1);
  await wrapButton(page).click();
  await page.locator('[data-choice=cancel]').click();
  const groups = await groupsOf(page);
  const wrapper = groups.find((g) => !['g1', 'g2'].includes(g.id));
  expect(wrapper.cardIds).toEqual([]);
  expect(groups.find((g) => g.id === 'g1').parentId).toBe(wrapper.id);
  expect(groups.find((g) => g.id === 'g1').cardIds).toEqual(['a', 'b']);
});

test('a partly selected group cannot be wrapped and explains why', async ({ page }) => {
  await load(page, FLAT);
  await pick(page, ['a', 'b', 'c']);
  const button = wrapButton(page);
  await expect(button).toBeDisabled();
  await expect(button).toHaveText('Tạo nhóm');
  await expect(button).toHaveAttribute('title', PARTIAL);
});

test('groups at different levels or too deep cannot be wrapped', async ({ page }) => {
  await load(page, MIXED);
  const button = wrapButton(page);
  await pick(page, ['a', 'b', 'c']);
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute('title', LEVEL);
  await page.keyboard.press('Escape');
  await pick(page, ['a1', 'b1', 'c1']);
  await expect(button).toBeDisabled();
  await expect(button).toHaveText('Tạo nhóm');
  await expect(button).toHaveAttribute('title', TOO_DEEP);
});

test('English labels use the singular hint for one group', async ({ page }) => {
  await load(page, FLAT);
  await locale(page, 'en');
  await pick(page, ['a', 'b']);
  const button = wrapButton(page);
  await expect(button).toBeEnabled();
  await expect(button).toHaveText('Wrap in parent group');
  await expect(button).toHaveAttribute(
    'title',
    'Wrap the selected group (and notes at the same level) in a new parent group',
  );
  await page.keyboard.press('Escape');
  await pick(page, ['a', 'b', 'c', 'd']);
  await expect(button).toHaveAttribute(
    'title',
    'Wrap the 2 selected groups (and notes at the same level) in a new parent group',
  );
});

test('at 1000x800 typing right after wrapping replaces the placeholder name', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await load(page, FLAT);
  await pick(page, ['a', 'b', 'c', 'd']);
  await wrapButton(page).click();
  await expect(page.locator('#group-name')).toBeFocused();
  await page.keyboard.type('Typed');
  await expect(page.locator('#group-name')).toHaveValue('Typed');
});

test('the aria-disabled create button stays focusable and Enter explains why', async ({ page }) => {
  await load(page, FLAT);
  const original = await groupsOf(page);
  await pick(page, ['a', 'b', 'c']);
  const button = wrapButton(page);
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await button.focus();
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#toast')).toHaveText(PARTIAL);
  await expect(page.locator('#group-name')).toHaveCount(0);
  expect(await groupsOf(page)).toEqual(original);
});

test('after wrap and Cancel focus is not on body and Enter does not stack a second parent', async ({
  page,
}) => {
  await load(page, FLAT);
  await pick(page, ['a', 'b', 'c', 'd']);
  await wrapButton(page).click();
  await page.locator('[data-choice=cancel]').click();
  await expect(page.locator('#group-name')).toBeHidden();
  const groups = await groupsOf(page);
  expect(groups).toHaveLength(3);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  await expect(page.locator('.graph-card.selected')).toHaveCount(0);
  // The selection is cleared, so Enter on the focused frame cannot wrap again.
  await page.keyboard.press('Enter');
  await expect(page.locator('#group-name')).toBeHidden();
  expect(await groupsOf(page)).toHaveLength(3);
});

test('the wrap button works from the keyboard and the editor returns focus sensibly', async ({
  page,
}) => {
  await load(page, FLAT);
  await pick(page, ['a', 'b', 'c', 'd']);
  const button = wrapButton(page);
  await button.focus();
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#group-name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#group-name')).toBeHidden();
  await expect(page.locator('#toast')).toHaveText(UNDO_TOAST);
  const active = await page.evaluate(() => {
    const el = document.activeElement;
    return el && el !== document.body ? el.tagName + ':' + (el.dataset.action || el.id || '') : '';
  });
  expect(active).not.toBe('');
  const groups = await groupsOf(page);
  expect(groups.some((g) => g.cardIds.length === 0 && !g.parentId && g.id !== 'g1')).toBe(true);
});
