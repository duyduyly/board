import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { locale, projectAction, theme, view } from './ui-driver.mjs';

// E081: a Timeline group node has its own background colour (group `style.backgroundColor`), set from the
// shared colour menu. Default is "From first note"; the colour never reaches Note Board or Mind Map.
const FIXTURE = new URL('./fixtures/timeline-groups.json', import.meta.url);
const DEV = 'grp-dev';
const SAGE = '#E3EFE8';
const CUSTOM = '#336699';
// The Timeline shows the default yellow note paper as this cream.
const FIRST_PAPER = '#FFF5D6';
const GROUPS = 'card-atlas:groups';

const timelineView = (page) => page.locator('section#timeline-view');
const node = (page, id = DEV) =>
  page.locator(`#timeline-view li.timeline-group-node[data-group-id="${id}"]`);
const paper = (page, id = DEV) => node(page, id).locator('article.timeline-card');
const palette = (page, id = DEV) =>
  node(page, id).locator('button.timeline-color[data-timeline-action="group-color"]');
const popover = (page) => page.locator('#card-color-popover');
const option = (page, swatch) => popover(page).locator(`[data-swatch="${swatch}"]`);

const inline = (locator, name) =>
  locator.evaluate((el, prop) => el.style.getPropertyValue(prop).trim(), name);
const undoDepth = (page) =>
  page.evaluate(async () => (await import('/assets/js/app.js')).store.undoStack.length);
const groupStyle = (page) =>
  page.evaluate(
    async ([key, id]) => {
      const { store } = await import('/assets/js/app.js');
      return store.project.extensions[key].groups.find((g) => g.id === id).style ?? null;
    },
    [GROUPS, DEV],
  );
const cardStyles = (page) =>
  page.evaluate(async () =>
    JSON.stringify((await import('/assets/js/app.js')).store.project.cards.map((c) => c.style)),
  );
// Computed look of every group frame in the active view, keyed by group id.
const frameLook = (page) =>
  page.locator('.group-frame').evaluateAll((els) =>
    els.map((el) => {
      const s = window.getComputedStyle(el);
      const look = {};
      for (const k of ['backgroundColor', 'borderTopColor', 'color', 'opacity', 'width', 'height'])
        look[k] = s[k];
      return [el.dataset.groupId, look];
    }),
  );

async function openFixture(page) {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'timeline-groups.json',
    mimeType: 'application/json',
    buffer: await fs.readFile(FIXTURE),
  });
  await page
    .locator('[data-choice=apply]')
    .click({ timeout: 2000 })
    .catch(() => {});
  await expect(page.locator('#timeline-view li.timeline-entry').first()).toBeVisible();
}
async function showTimeline(page) {
  await page.locator('[data-map-view=timeline]').click();
  await expect(timelineView(page)).toBeVisible();
}
async function openMenu(page) {
  await palette(page).click();
  await expect(popover(page)).toBeVisible();
}

test('the group palette opens the shared menu with "From first note" checked on the first note paper', async ({
  page,
}) => {
  await openFixture(page);
  await expect(palette(page)).toHaveAttribute('aria-haspopup', 'menu');
  await expect(palette(page)).toHaveAttribute('aria-label', 'Đổi màu nền nhóm Development');
  await openMenu(page);
  const auto = option(page, 'default');
  await expect(auto).toHaveAttribute('aria-checked', 'true');
  await expect(auto).toHaveAttribute('aria-label', 'Theo note đầu tiên');
  await expect(option(page, 'sage')).toHaveAttribute('aria-checked', 'false');
  expect(
    (await auto.evaluate((el) => el.style.getPropertyValue('--swatch').trim())).toUpperCase(),
  ).toBe(FIRST_PAPER);
  await page.keyboard.press('Escape');
  await expect(popover(page)).not.toBeVisible();
  await expect(palette(page)).toBeFocused();
});

test('Sage sets the node paper only: theme ink, notes unchanged, frames identical, one Undo', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openFixture(page);
  const looks = {};
  for (const name of ['card', 'mind']) {
    await view(page, name);
    looks[name] = await frameLook(page);
    if (name === 'card') expect(looks.card.map(([id]) => id)).toContain(DEV);
  }
  const notes = await cardStyles(page);
  await showTimeline(page);
  const depth = await undoDepth(page);
  expect(await inline(paper(page), '--card-ink')).toBe('#23332D');

  await openMenu(page);
  await option(page, 'sage').click();
  await expect(popover(page)).not.toBeVisible();
  expect(await inline(paper(page), '--card-background')).toBe(SAGE);
  expect(await inline(paper(page), '--card-ink')).toBe('');
  expect(await inline(paper(page), '--card-border')).toBe('');
  expect(await groupStyle(page)).toEqual({ backgroundColor: SAGE });
  expect(await undoDepth(page)).toBe(depth + 1);
  expect(await cardStyles(page)).toBe(notes);
  await expect(palette(page)).toBeFocused();

  for (const name of ['mind', 'card']) {
    await view(page, name);
    expect(await frameLook(page), name).toEqual(looks[name]);
  }
  await showTimeline(page);
  await projectAction(page, 'undo');
  expect(await groupStyle(page)).toBeNull();
  expect(await undoDepth(page)).toBe(depth);
  expect(await inline(paper(page), '--card-ink')).toBe('#23332D');
  expect(errors).toEqual([]);
});

test('custom colour through the native input commits once; "From first note" removes the style', async ({
  page,
}) => {
  await openFixture(page);
  const depth = await undoDepth(page);
  await openMenu(page);
  await popover(page).locator('.card-color-input').fill(CUSTOM);
  await expect(popover(page)).not.toBeVisible();
  expect(await groupStyle(page)).toEqual({ backgroundColor: CUSTOM.toUpperCase() });
  expect(await undoDepth(page)).toBe(depth + 1);
  expect(await inline(paper(page), '--card-background')).toBe(CUSTOM);
  await expect(palette(page)).toBeFocused();

  await openMenu(page);
  await expect(popover(page).locator('.card-color-custom')).toHaveAttribute('data-checked', 'true');
  await expect(option(page, 'default')).toHaveAttribute('aria-checked', 'false');
  await option(page, 'default').click();
  expect(await groupStyle(page)).toBeNull();
  expect(await undoDepth(page)).toBe(depth + 2);
  // The first note's cream paper returns.
  expect(await inline(paper(page), '--card-ink')).toBe('#23332D');
  expect(await inline(paper(page), '--card-background')).not.toBe(CUSTOM);
  await expect(palette(page)).toBeFocused();

  // Choosing the colour already in effect is not a command.
  await openMenu(page);
  await option(page, 'default').click();
  expect(await undoDepth(page)).toBe(depth + 2);
});

test('the colour survives export and import', async ({ page }) => {
  await openFixture(page);
  await openMenu(page);
  await option(page, 'sage').click();
  const download = page.waitForEvent('download');
  await projectAction(page, 'export');
  const exported = JSON.parse(await fs.readFile(await (await download).path(), 'utf8'));
  expect(exported.extensions[GROUPS].groups.find((g) => g.id === DEV).style).toEqual({
    backgroundColor: SAGE,
  });
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'project.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await page.locator('[data-choice=apply]').click();
  await showTimeline(page);
  expect(await groupStyle(page)).toEqual({ backgroundColor: SAGE });
  expect(await inline(paper(page), '--card-background')).toBe(SAGE);
});

test('English labels, dark theme and keyboard: Enter opens, arrows and Enter pick, focus returns', async ({
  page,
}) => {
  await openFixture(page);
  await locale(page, 'en');
  await expect(palette(page)).toHaveAttribute(
    'aria-label',
    'Change background color of group Development',
  );
  await palette(page).focus();
  await page.keyboard.press('Enter');
  await expect(popover(page)).toBeVisible();
  await expect(option(page, 'default')).toBeFocused();
  await expect(option(page, 'default')).toHaveAttribute('aria-label', 'From first note');
  await page.keyboard.press('ArrowDown');
  await expect(option(page, 'sage')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(popover(page)).not.toBeVisible();
  await expect(palette(page)).toBeFocused();
  expect(await groupStyle(page)).toEqual({ backgroundColor: SAGE });

  const lightInk = await paper(page)
    .locator('h3')
    .evaluate((el) => window.getComputedStyle(el).color);
  await theme(page);
  await expect(page.locator(':root')).toHaveAttribute('data-theme', 'dark');
  expect(await inline(paper(page), '--card-background')).toBe(SAGE);
  expect(await inline(paper(page), '--card-ink')).toBe('');
  const darkInk = await paper(page)
    .locator('h3')
    .evaluate((el) => window.getComputedStyle(el).color);
  expect(darkInk).not.toBe(lightInk);
  await openMenu(page);
  await expect(option(page, 'sage')).toHaveAttribute('aria-checked', 'true');
  await expect(option(page, 'default')).toHaveAttribute('aria-label', 'From first note');
});

test('the keyboard focus ring of the group palette is drawn, not clipped by the icon mask', async ({
  page,
}) => {
  await openFixture(page);
  const button = palette(page);
  const box = await button.boundingBox();
  const clip = { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 };
  await page.mouse.move(0, 0);
  const idle = await page.screenshot({ clip });
  await page.keyboard.press('Tab');
  await button.focus();
  await expect(button).toBeFocused();
  expect(await button.evaluate((el) => window.getComputedStyle(el).mask)).not.toMatch(/url/);
  const focused = await page.screenshot({ clip });
  // A clipped ring would leave the pixels around the button unchanged.
  expect(focused.equals(idle)).toBe(false);
});
