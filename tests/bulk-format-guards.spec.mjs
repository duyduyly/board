import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { view as switchMapView } from './ui-driver.mjs';

const OVERVIEW_FIXTURE = JSON.parse(
  fs.readFileSync(new URL('./fixtures/timeline-boards-project.json', import.meta.url), 'utf8'),
);

const card = (page, id) => page.locator(`.graph-card[data-id="${id}"]`);
const dock = (page) => page.locator('#format-inspector');
const bulk = (page) => page.locator('#inspector-bulk form.bulk-format');
const formatButton = (page) => page.locator('[data-action=selection-format]');
const width = (page) => bulk(page).locator('input[name=borderWidth]');
const apply = (page) => bulk(page).locator('button[type=submit]');
const historyLength = (page) =>
  page.evaluate(async () => (await import('/assets/js/app.js')).store.undoStack.length);
const borderWidths = (page) =>
  page.evaluate(async () =>
    (await import('/assets/js/app.js')).store.project.cards.map(
      (c) => c.extensions?.['card-atlas:appearance']?.borderWidth ?? null,
    ),
  );

// Default notes use a 14.5 px title; integerTitle pins 14 so other tests do not depend on it.
async function setup(page, { integerTitle = true } = {}) {
  await page.goto('/');
  const cards = ['a', 'b', 'c', 'd'].map((id, i) => ({
    id,
    title: 'Card ' + id,
    summary: 'Example ' + id,
    type: 'test',
    tags: [],
    content: '# Lesson ' + id,
    position: { x: 50 + (i % 2) * 320, y: 50 + Math.floor(i / 2) * 240 },
    size: { width: 220, height: 160 },
    style: { backgroundColor: i % 2 ? '#fde68a' : '#ffffff', textColor: '#203047' },
    extensions: {
      ...(integerTitle ? { 'card-atlas:appearance': { titleFontSize: 14 } } : {}),
      ...(i === 3 ? { 'card-atlas:metadata': { pinned: true } } : {}),
    },
  }));
  const project = {
    version: '1.0',
    metadata: { title: 'Bulk guards', description: '' },
    canvas: { zoom: 1, position: { x: 40, y: 30 } },
    cards,
    relations: [
      {
        id: 'ab',
        source: 'a',
        target: 'b',
        extensions: { 'card-atlas:mind-map': { kind: 'branch' } },
      },
    ],
    extensions: {
      'card-atlas:mind-map': { rootId: 'a' },
      'card-atlas:views': {
        mindMap: {
          positions: Object.fromEntries(cards.map((c) => [c.id, { ...c.position }])),
          sizes: Object.fromEntries(cards.map((c) => [c.id, { ...c.size }])),
          viewport: { zoom: 1, position: { x: 40, y: 30 } },
        },
      },
    },
  };
  await page.locator('#file-input').setInputFiles({
    name: 'bulk.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page.locator('[data-choice=apply]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
}

async function choose(page, id, shift = false) {
  const el = card(page, id);
  const box = await el.boundingBox();
  await el.click({
    modifiers: shift ? ['Shift'] : [],
    position: { x: 25, y: box.height - 24 },
  });
}

async function openBulk(page, ids = ['a', 'b']) {
  await choose(page, ids[0]);
  for (const id of ids.slice(1)) await choose(page, id, true);
  await expect(formatButton(page)).toBeVisible();
  await formatButton(page).click();
  await expect(bulk(page)).toBeVisible();
}

async function dirtyWidth(page, value = '3') {
  await width(page).fill(value);
  await expect(apply(page)).toBeEnabled();
}

const modalChoice = (page, choice) => page.locator(`[data-choice=${choice}]`);

test.describe('Bulk format guards', () => {
  test('keyboard-only path edits and applies one command', async ({ page }) => {
    await setup(page);
    await choose(page, 'a');
    await choose(page, 'b', true);
    await formatButton(page).focus();
    await page.keyboard.press('Enter');
    await expect(bulk(page)).toBeVisible();
    await expect(page.locator('#inspector-tabs button.active')).toBeFocused();
    const before = await historyLength(page);
    await width(page).focus();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('3');
    await expect(bulk(page).locator('.bulk-format-row[data-changed]')).toHaveCount(1);
    await expect(apply(page)).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(page.locator('#toast')).toContainText('2');
    await expect(page.locator('#toast')).toHaveAttribute('data-position', 'top');
    expect(await historyLength(page)).toBe(before + 1);
    expect(await borderWidths(page)).toEqual([3, 3, null, null]);
    await expect(dock(page)).toBeVisible();
    await expect(width(page)).toHaveValue('3');
    await expect(bulk(page).locator('.bulk-format-row[data-changed]')).toHaveCount(0);
    await expect(apply(page)).toBeDisabled();
  });

  test('Escape, outside click, selection change, view switch and Undo go through the guard', async ({
    page,
  }) => {
    await setup(page);
    await openBulk(page);
    // One committed change first so Undo is available.
    await dirtyWidth(page, '2');
    await apply(page).click();
    await expect(apply(page)).toBeDisabled();
    await dirtyWidth(page, '3');
    // Escape: Cancel keeps the draft, Discard closes the dock.
    await width(page).press('Escape');
    await expect(page.locator('#modal')).toBeVisible();
    await modalChoice(page, 'cancel').click();
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect(width(page)).toHaveValue('3');
    await expect(dock(page)).toBeVisible();
    // Outside click.
    await page.locator('#canvas-region').click({ position: { x: 12, y: 100 } });
    await expect(page.locator('#modal')).toBeVisible();
    await modalChoice(page, 'cancel').click();
    await expect(width(page)).toHaveValue('3');
    // Selection change (Shift+click a third note) is held back by the same guard.
    await choose(page, 'c', true);
    await expect(page.locator('#modal')).toBeVisible();
    await modalChoice(page, 'cancel').click();
    await expect(width(page)).toHaveValue('3');
    await expect(page.locator('#selection-count')).toContainText('2');
    // View switch.
    await page.locator('[data-map-view=mind]').click();
    await expect(page.locator('#modal')).toBeVisible();
    await modalChoice(page, 'cancel').click();
    await expect(page.locator('[data-map-view=card]')).toHaveAttribute('aria-pressed', 'true');
    await expect(width(page)).toHaveValue('3');
    // Undo.
    await page.locator('[data-action=undo]').click();
    await expect(page.locator('#modal')).toBeVisible();
    await modalChoice(page, 'cancel').click();
    await expect(width(page)).toHaveValue('3');
    // Nothing was committed by any of the cancelled paths.
    expect(await borderWidths(page)).toEqual([2, 2, null, null]);
    // Discard closes the dock and drops the draft.
    await width(page).press('Escape');
    await modalChoice(page, 'discard').click();
    await expect(dock(page)).not.toBeVisible();
    expect(await borderWidths(page)).toEqual([2, 2, null, null]);
  });

  test('a dirty view switch can be discarded and clean paths close without a prompt', async ({
    page,
  }) => {
    await setup(page);
    await openBulk(page);
    await dirtyWidth(page);
    await page.locator('[data-map-view=mind]').click();
    await expect(page.locator('#modal')).toBeVisible();
    await modalChoice(page, 'discard').click();
    await expect(dock(page)).not.toBeVisible();
    expect(await borderWidths(page)).toEqual([null, null, null, null]);
    // Clean dock: Escape closes immediately.
    await switchMapView(page, 'card');
    // The selection survives the view switch; the bar button reopens bulk mode.
    await expect(formatButton(page)).toBeVisible();
    await formatButton(page).click();
    await expect(bulk(page)).toBeVisible();
    await width(page).press('Escape');
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect(dock(page)).not.toBeVisible();
  });

  test('per-row reset and Discard restore the controls', async ({ page }) => {
    await setup(page);
    await openBulk(page);
    const row = bulk(page)
      .locator('.bulk-format-row')

      .filter({ has: page.locator('input[name=borderWidth]') });
    const reset = row.locator('button.bulk-format-reset');
    await expect(reset).toBeHidden();
    const initial = await width(page).inputValue();
    await dirtyWidth(page, '5');
    await expect(row).toHaveAttribute('data-changed', '');
    await expect(reset).toBeVisible();
    await expect(reset).toHaveAttribute('aria-label', /.+/);
    await reset.focus();
    await page.keyboard.press('Enter');
    await expect(width(page)).toHaveValue(initial);
    await expect(width(page)).toBeFocused();
    await expect(row).not.toHaveAttribute('data-changed', '');
    await expect(apply(page)).toBeDisabled();
    // Discard drops several pending rows and the dock closes cleanly afterwards.
    await dirtyWidth(page, '4');
    await bulk(page).locator('input[name="fontSize.title"]').fill('20');
    await expect(bulk(page).locator('.bulk-format-row[data-changed]')).toHaveCount(2);
    await bulk(page).locator('.bulk-format-discard').click();
    await expect(bulk(page).locator('.bulk-format-row[data-changed]')).toHaveCount(0);
    await expect(width(page)).toHaveValue(initial);
    await width(page).press('Escape');
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect(dock(page)).not.toBeVisible();
  });

  // Regression: the default title size is 14.5, which must not make the untouched size field invalid.
  test('border width alone applies on notes with the default 14.5 px title size', async ({
    page,
  }) => {
    await setup(page, { integerTitle: false });
    await openBulk(page);
    await dirtyWidth(page, '3');
    await apply(page).click();
    expect(await borderWidths(page)).toEqual([3, 3, null, null]);
  });

  test('Text & tags tab is disabled in bulk mode and the Note tab stays usable', async ({
    page,
  }) => {
    await setup(page);
    await openBulk(page, ['a', 'd']);
    const tabs = page.locator('#inspector-tabs button');
    await expect(tabs.nth(1)).toBeDisabled();
    await expect(tabs.nth(1)).toHaveAttribute('title', /.+: .+/);
    await expect(tabs.nth(2)).toBeEnabled();
    await expect(page.locator('#inspector-fields')).toBeHidden();
    await expect(bulk(page).locator('.bulk-format-scope')).toContainText('1');
    // Page tab still works and returns to the bulk form without losing the selection.
    await tabs.nth(0).click();
    await expect(bulk(page)).toBeHidden();
    await tabs.nth(2).click();
    await expect(bulk(page)).toBeVisible();
    await expect(page.locator('#selection-count')).toContainText('2');
  });

  // With the single-note dock open, a canvas Shift+click still closes a clean dock before the
  // selection changes (only an open bulk form keeps the dock). The selection must still grow to both notes (R1: no collapse to the
  // primary note), without a prompt, and the selection bar Format button then opens bulk mode.
  test('Shift+click a second note with the single-note Note tab open keeps both notes selected', async ({
    page,
  }) => {
    await setup(page);
    await choose(page, 'a');
    await page.locator('#project-menu > summary').click();
    await page.locator('[data-action=inspector]').first().click();
    await page.locator('#inspector-tabs button').nth(2).click();
    await expect(page.locator('#inspector-fields')).toBeVisible();
    await expect(bulk(page)).toBeHidden();
    await choose(page, 'b', true);
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect(page.locator('#selection-count')).toContainText('2');
    await expect(card(page, 'a')).toHaveClass(/selected/);
    await expect(card(page, 'b')).toHaveClass(/selected/);
    await expect(formatButton(page)).toBeVisible();
    await formatButton(page).click();
    await expect(bulk(page)).toBeVisible();
    await expect(page.locator('#inspector-fields')).toBeHidden();
    await expect(bulk(page).locator('.bulk-format-scope')).toContainText('2');
  });

  // F01: the global Escape handler must not clear the selection behind a dirty dock draft.
  test('Escape with focus outside the dock keeps a dirty draft behind the guard', async ({
    page,
  }) => {
    await setup(page);
    await openBulk(page);
    await dirtyWidth(page, '3');
    await formatButton(page).focus();
    await page.keyboard.press('Escape');
    await expect(page.locator('#modal')).toBeVisible();
    await modalChoice(page, 'cancel').click();
    await expect(page.locator('#selection-count')).toContainText('2');
    await expect(width(page)).toHaveValue('3');
    await expect(dock(page)).toBeVisible();
    expect(await borderWidths(page)).toEqual([null, null, null, null]);
  });

  // F02: Shift+click on the canvas extends a bulk selection without closing a clean dock.
  test('Shift+click another note keeps a clean bulk dock open and re-syncs the scope', async ({
    page,
  }) => {
    await setup(page);
    await openBulk(page);
    await expect(bulk(page).locator('.bulk-format-scope')).toContainText('2');
    await choose(page, 'c', true);
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect(page.locator('#selection-count')).toContainText('3');
    await expect(dock(page)).toBeVisible();
    await expect(bulk(page)).toBeVisible();
    await expect(bulk(page).locator('.bulk-format-scope')).toContainText('3');
  });

  // F03: an emptied selection must not leave an empty Note tab behind.
  test('clearing the selection while the bulk form is open leaves the Global tab', async ({
    page,
  }) => {
    await setup(page);
    await openBulk(page);
    await formatButton(page).focus();
    await page.keyboard.press('Escape');
    await expect(bulk(page)).toBeHidden();
    await expect(page.locator('#inspector-fields')).toBeHidden();
    await expect(page.locator('#inspector-tabs button').nth(0)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('#inspector-tabs button').nth(2)).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  // F08: picking the initial colour again is not a pending change.
  test('picking the initial colour back clears the pending change', async ({ page }) => {
    await setup(page);
    await openBulk(page, ['a', 'c']);
    const input = bulk(page).locator('input[name=borderColor]');
    const row = bulk(page).locator('.bulk-format-row', {
      has: page.locator('input[name=borderColor]'),
    });
    const initial = await input.inputValue();
    await input.fill('#ff0000');
    await expect(row).toHaveAttribute('data-changed', '');
    await expect(apply(page)).toBeEnabled();
    await input.fill(initial);
    await expect(row).not.toHaveAttribute('data-changed', '');
    await expect(apply(page)).toBeDisabled();
  });

  test('dropping from several selected notes to one leaves single-note selection and no bulk form', async ({
    page,
  }) => {
    await setup(page);
    await openBulk(page, ['a', 'b', 'c']);
    await choose(page, 'c', true);
    await expect(page.locator('#selection-count')).toContainText('2');
    await expect(formatButton(page)).toBeVisible();
    await choose(page, 'b', true);
    await expect(card(page, 'a')).toHaveClass(/selected/);
    await expect(card(page, 'b')).not.toHaveClass(/selected/);
    await expect(formatButton(page)).toBeHidden();
    await expect(bulk(page)).toBeHidden();
    await expect(page.locator('#modal')).not.toBeVisible();
  });

  test('locale switch while dirty keeps the pending patch and relabels', async ({ page }) => {
    await setup(page);
    await openBulk(page);
    await dirtyWidth(page, '6');
    const viScope = await bulk(page).locator('.bulk-format-scope').textContent();
    await page.locator('#locale').selectOption('en');
    await expect(bulk(page).locator('.bulk-format-scope')).not.toHaveText(viScope);
    await expect(bulk(page).locator('.bulk-format-scope')).toContainText('Format 2 notes');
    await expect(width(page)).toHaveValue('6');
    await expect(bulk(page).locator('.bulk-format-row[data-changed]')).toHaveCount(1);
    await expect(apply(page)).toBeEnabled();
    await page.locator('#locale').selectOption('vi');
    await expect(bulk(page).locator('.bulk-format-scope')).toHaveText(viScope);
    await expect(width(page)).toHaveValue('6');
    await apply(page).click();
    expect(await borderWidths(page)).toEqual([6, 6, null, null]);
  });

  for (const [name, size] of [
    ['1440x900', { width: 1440, height: 900 }],
    ['1000x800', { width: 1000, height: 800 }],
  ]) {
    for (const mode of ['light', 'dark']) {
      test(`dock fits with actions visible at ${name} in ${mode}`, async ({ page }) => {
        await page.setViewportSize(size);
        await setup(page);
        if (mode === 'dark') {
          await page.locator('#theme-toggle').click();
          await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
        } else await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
        await openBulk(page);
        await dirtyWidth(page, '2');
        const metrics = await dock(page).evaluate((el) => ({
          scroll: el.scrollWidth,
          client: el.clientWidth,
          page: document.documentElement.scrollWidth <= window.innerWidth,
        }));
        expect(metrics.scroll).toBeLessThanOrEqual(metrics.client);
        expect(metrics.page).toBe(true);
        await apply(page).scrollIntoViewIfNeeded();
        for (const target of [
          apply(page),
          bulk(page).locator('.bulk-format-discard'),
          bulk(page).locator('.bulk-format-scope'),
        ]) {
          await expect(target).toBeVisible();
          const box = await target.boundingBox();
          const dockBox = await dock(page).boundingBox();
          expect(box.x).toBeGreaterThanOrEqual(dockBox.x - 1);
          expect(box.x + box.width).toBeLessThanOrEqual(dockBox.x + dockBox.width + 1);
          expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
        }
        // Scope text and Apply keep a readable contrast against their backgrounds.
        const ratio = await page.evaluate(() => {
          const parse = (value) => value.match(/[\d.]+/g).map(Number);
          const lum = ([r, g, b]) => {
            const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
          };
          const background = (el) => {
            for (let node = el; node; node = node.parentElement) {
              const c = parse(window.getComputedStyle(node).backgroundColor);
              if (c.length < 4 || c[3] > 0.5) return c;
            }
            return [255, 255, 255];
          };
          const el = document.querySelector('#inspector-bulk .bulk-format-scope');
          const fg = lum(parse(window.getComputedStyle(el).color));
          const bg = lum(background(el));
          return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        });
        expect(ratio).toBeGreaterThanOrEqual(4.5);
        await page.screenshot({ path: `.cache/t08-${name}-${mode}.png` });
      });
    }
  }

  test('board overview disables the Format button with a reason', async ({ page }) => {
    await page.goto('/');
    await page.locator('#file-input').setInputFiles({
      name: 'timeline-boards.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(OVERVIEW_FIXTURE)),
    });
    const confirm = page.locator('[data-choice=apply]');
    if (await confirm.isVisible({ timeout: 1500 }).catch(() => false)) await confirm.click();
    await page.locator('.timeline-overview[data-timeline-action=overview]').click();
    await expect(page.locator('#canvas-region')).toHaveClass(/board-overview/);
    const cards = page.locator('.graph-card');
    await expect(cards).toHaveCount(9);
    await cards.nth(0).click({ position: { x: 25, y: 20 } });
    await cards.nth(1).click({ modifiers: ['Shift'], position: { x: 25, y: 20 } });
    await expect(page.locator('#selection-count')).toContainText('2');
    await expect(formatButton(page)).toBeVisible();
    await expect(formatButton(page)).toHaveAttribute('aria-disabled', 'true');
    // Playwright treats aria-disabled as not actionable; a real user can still click it.
    await formatButton(page).click({ force: true });
    await expect(page.locator('#toast')).toBeVisible();
    await expect(page.locator('#toast')).toContainText(/Xem tất cả/);
    await expect(dock(page)).not.toBeVisible();
  });
});
