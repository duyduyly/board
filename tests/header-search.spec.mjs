import { test, expect } from '@playwright/test';
import { locale, theme } from './ui-driver.mjs';

const input = (page) => page.locator('#search');
const panel = (page) => page.locator('#search-results');
const trigger = (page) => page.locator('[data-action=search]');
const rows = (page) => page.locator('#card-list div.card-row[role=option]');
const detail = (page) => page.locator('#detail-panel');

async function openExample(page) {
  await page.goto('/?examples=all');
  await page.locator('[data-action=example]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
}
// Fields never overflow the toolbar and the panel stays inside the viewport.
async function expectPanelInViewport(page) {
  const vp = page.viewportSize();
  const box = await panel(page).boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
}
async function expectNoToolbarOverflow(page) {
  const overflow = await page.locator('.toolbar').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize().width,
  );
}

test('the field lives in the header on the Note Board, Mind Map and Timeline views, not on Home', async ({
  page,
}) => {
  await page.goto('/?examples=all');
  await expect(input(page)).toBeHidden();
  await expect(trigger(page)).toBeHidden();
  await page.locator('[data-action=example]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
  for (const mode of ['card', 'mind', 'timeline']) {
    await page.locator('[data-map-view="' + mode + '"]').click();
    if (await page.locator('#mind-convert-root').isVisible())
      await page.locator('[data-choice=apply]').click();
    await expect(page.locator('[data-map-view="' + mode + '"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(input(page)).toBeVisible();
    await expect(page.locator('.toolbar #note-search')).toBeVisible();
  }
});

test('combobox ARIA reflects open state, highlight and a polite count', async ({ page }) => {
  await openExample(page);
  await expect(input(page)).toHaveAttribute('role', 'combobox');
  await expect(input(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('#search-count')).toHaveAttribute('role', 'status');
  await input(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(input(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#card-list')).toHaveAttribute('role', 'listbox');
  await expect(rows(page).first()).toHaveAttribute('aria-selected', 'false');
  await page.keyboard.press('ArrowDown');
  const active = await input(page).getAttribute('aria-activedescendant');
  expect(active).toBeTruthy();
  const row = page.locator('#' + active);
  await expect(row).toHaveAttribute('role', 'option');
  await expect(row).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[aria-selected=true]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(input(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(input(page)).not.toHaveAttribute('aria-activedescendant', /.+/);
});

test('Ctrl+F opens the panel and focuses the field', async ({ page }) => {
  await openExample(page);
  await page.keyboard.press('Control+f');
  await expect(panel(page)).toBeVisible();
  await expect(input(page)).toBeFocused();
});

test('Escape with the panel closed keeps the query and does not reopen the panel', async ({
  page,
}) => {
  await openExample(page);
  await page.keyboard.press('Control+f');
  await input(page).fill('a');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(input(page)).toHaveValue('a');
});

test('Ctrl+F in the field with the panel closed opens it and selects the text', async ({
  page,
}) => {
  await openExample(page);
  await page.keyboard.press('Control+f');
  await input(page).fill('a');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(input(page)).toBeFocused();
  await page.keyboard.press('Control+f');
  await expect(panel(page)).toBeVisible();
  expect(
    await input(page).evaluate(
      (el) => el.selectionStart === 0 && el.selectionEnd === el.value.length,
    ),
  ).toBe(true);
});

test('choosing a result then closing Detail leaves focus on the note: Escape deselects, Ctrl+Z undoes', async ({
  page,
}) => {
  await openExample(page);
  await page.keyboard.press('Control+f');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(detail(page)).toBeVisible();
  await detail(page).locator('[data-action=close]').click();
  await expect(detail(page)).toBeHidden();
  await expect(page.locator('.graph-card.selected')).toBeFocused();
  await page.keyboard.press('Control+d');
  await expect(page.locator('.graph-card')).toHaveCount(5);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.graph-card')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await expect(page.locator('.graph-card.selected')).toHaveCount(0);
});

test('Arrow keys move the highlight and Enter opens Detail for the note', async ({ page }) => {
  await openExample(page);
  await page.keyboard.press('Control+f');
  await input(page).fill('a');
  const count = await rows(page).count();
  expect(count).toBeGreaterThan(1);
  await expect(rows(page).first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(rows(page).nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(rows(page).first()).toHaveAttribute('aria-selected', 'false');
  await page.keyboard.press('ArrowUp');
  await expect(rows(page).first()).toHaveAttribute('aria-selected', 'true');
  const id = await rows(page).first().getAttribute('data-card-id');
  await page.keyboard.press('Enter');
  await expect(detail(page)).toBeVisible();
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('.graph-card.selected')).toHaveAttribute('data-id', id);
});

test('Escape closes the panel, returns focus to the opener and keeps the canvas selection', async ({
  page,
}) => {
  await openExample(page);
  const card = page.locator('.graph-card').first();
  await card.click();
  await expect(page.locator('.graph-card.selected')).toHaveCount(1);
  const selectedId = await page.locator('.graph-card.selected').getAttribute('data-id');
  await trigger(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(input(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(trigger(page)).toBeFocused();
  await expect(page.locator('.graph-card.selected')).toHaveAttribute('data-id', selectedId);
});

test('Tab and an outside click close the panel', async ({ page }) => {
  await openExample(page);
  await page.keyboard.press('Control+f');
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(panel(page)).toBeHidden();
  await page.keyboard.press('Control+f');
  await expect(panel(page)).toBeVisible();
  await page.locator('#canvas-region').click({ position: { x: 700, y: 600 } });
  await expect(panel(page)).toBeHidden();
});

test('closing Detail restores focus without reopening the search panel', async ({ page }) => {
  await openExample(page);
  await page.keyboard.press('Control+f');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(detail(page)).toBeVisible();
  await detail(page).locator('[data-action=close]').click();
  await expect(detail(page)).toBeHidden();
  await expect(panel(page)).toBeHidden();
  await expect(input(page)).toHaveAttribute('aria-expanded', 'false');
  // Focus landing on the field after Detail closes must not open the panel by itself.
  await input(page).focus();
  await expect(panel(page)).toBeHidden();
});

test('an empty query lists every note with a count and a mismatch shows the no-match text', async ({
  page,
}) => {
  await openExample(page);
  await trigger(page).click();
  await expect(rows(page)).toHaveCount(4);
  await expect(page.locator('#search-count')).toHaveText('4 note');
  await input(page).fill('zzzz-không-có');
  await expect(rows(page)).toHaveCount(0);
  await expect(panel(page)).toContainText('Không tìm thấy note');
  // One message only: the count and the key hint stay hidden when nothing matches.
  await expect(page.locator('#search-count')).toBeHidden();
  await expect(page.locator('.header-search-keys')).toBeHidden();
  await input(page).fill('');
  await expect(page.locator('#search-count')).toBeVisible();
  await expect(rows(page)).toHaveCount(4);
});

test('texts follow vi and en', async ({ page }) => {
  await openExample(page);
  await expect(input(page)).toHaveAttribute('placeholder', 'Tìm note…');
  await expect(trigger(page)).toHaveAttribute('title', 'Tìm note (Ctrl+F)');
  await locale(page, 'en');
  await expect(input(page)).toHaveAttribute('placeholder', 'Find notes…');
  await expect(trigger(page)).toHaveAttribute('title', 'Find notes (Ctrl+F)');
  await trigger(page).click();
  await expect(page.locator('#search-count')).toHaveText('4 notes');
  await input(page).fill('zzzz-none');
  await expect(panel(page)).toContainText('No matching notes');
  await expect(page.locator('#search-count')).toBeHidden();
  await expect(page.locator('#card-list')).toHaveAttribute('aria-label', 'Find notes');
  await expect(input(page)).toHaveAttribute('aria-label', 'Find notes…');
  await expect(page.locator('#note-search')).toHaveAttribute('aria-label', 'Find notes');
});

for (const mode of ['light', 'dark']) {
  test('panel uses theme tokens and stays readable in ' + mode, async ({ page }) => {
    await openExample(page);
    if (mode === 'dark') {
      await theme(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    }
    await page.keyboard.press('Control+f');
    await page.keyboard.press('ArrowDown');
    const colors = await page.evaluate(() => {
      const bg = (el) => window.getComputedStyle(el).backgroundColor;
      const luminance = (css) => {
        const [r, g, b] = css
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(Number);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      };
      const panel = document.querySelector('#search-results');
      const name = document.querySelector('#card-list .name');
      return {
        panelBg: bg(panel),
        panelLum: luminance(bg(panel)),
        textLum: luminance(window.getComputedStyle(name).color),
        opaque: !/rgba\(.*,\s*0\)$/.test(bg(panel)) && bg(panel) !== 'transparent',
      };
    });
    expect(colors.opaque).toBe(true);
    // Text contrasts with the panel: dark ink on a light panel, light ink on a dark panel.
    expect(Math.abs(colors.panelLum - colors.textLum)).toBeGreaterThan(0.4);
    if (mode === 'dark') expect(colors.panelLum).toBeLessThan(0.5);
    else expect(colors.panelLum).toBeGreaterThan(0.5);
    // The highlight carries a cue besides colour: a different background or an outline.
    const cue = await page.evaluate(() => {
      const selected = document.querySelector('#card-list [aria-selected=true]');
      const other = document.querySelector('#card-list [aria-selected=false]');
      const s = window.getComputedStyle(selected);
      const o = window.getComputedStyle(other);
      return {
        background: s.backgroundColor !== o.backgroundColor,
        edge:
          s.outlineStyle !== 'none' ||
          s.boxShadow !== 'none' ||
          s.borderLeftWidth !== o.borderLeftWidth ||
          s.fontWeight !== o.fontWeight,
      };
    });
    expect(cue.background || cue.edge).toBe(true);
  });
}

test('at 1440x900 the field is visible and the panel opens inside the viewport', async ({
  page,
}) => {
  await openExample(page);
  await expect(input(page)).toBeVisible();
  const box = await input(page).boundingBox();
  expect(box.width).toBeGreaterThan(100);
  await input(page).click();
  await expectPanelInViewport(page);
  await expectNoToolbarOverflow(page);
});

for (const size of [
  { width: 1000, height: 800 },
  { width: 801, height: 800 },
]) {
  test(
    'at ' + size.width + 'px only the icon shows and the panel stays in view',
    async ({ page }) => {
      await page.setViewportSize(size);
      await openExample(page);
      await expect(trigger(page)).toBeVisible();
      await expect(input(page)).toBeHidden();
      await expectNoToolbarOverflow(page);
      await trigger(page).click();
      await expect(input(page)).toBeVisible();
      await expect(input(page)).toBeFocused();
      await expect(panel(page)).toBeVisible();
      await expectPanelInViewport(page);
      await expectNoToolbarOverflow(page);
      await page.keyboard.press('Escape');
      await expect(panel(page)).toBeHidden();
      await expect(input(page)).toBeHidden();
      await expect(trigger(page)).toBeFocused();
    },
  );
}
