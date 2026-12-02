import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { locale, theme } from './ui-driver.mjs';

// E077 follow-ups: derived group chip look (F07), group pencil icon (P1), group Detail kind and
// empty text (P2), toolbar history focus (P3) and ChatGPT launcher clearance on the strip (P4).
const fixture = (name) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const GROUPS = fixture('timeline-groups.json');
const LEGACY = fixture('timeline-project.json');
const BEDROOM = 'grp-bedroom';

const timelineView = (page) => page.locator('section#timeline-view');
const node = (page, id) => page.locator(`#timeline-view [data-group-id="${id}"]`);
const entry = (page, id) => page.locator(`#timeline-view li.timeline-entry[data-card-id="${id}"]`);
const groupDetail = (page) => page.locator('#group-detail-panel');

async function openProject(page, text, name) {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  const apply = page.locator('[data-choice=apply]');
  if (await apply.isVisible({ timeout: 1500 }).catch(() => false)) await apply.click();
  await expect(timelineView(page)).toBeVisible();
  await expect(page.locator('#timeline-view li.timeline-entry').first()).toBeVisible();
}

const outlineStyle = (locator) =>
  locator.evaluate((el) => window.getComputedStyle(el).outlineStyle);

test.describe('E077 follow-ups', () => {
  test('F07: the Auto group chip has a dashed outline in light and dark; a manual chip has none', async ({
    page,
  }) => {
    await openProject(page, GROUPS, 'timeline-groups.json');
    const chip = node(page, BEDROOM).locator('button.timeline-status-chip');
    await expect(chip).toHaveClass(/is-derived/);
    for (const mode of ['light', 'dark']) {
      const dark = (await page.locator('html').getAttribute('data-theme')) === 'dark';
      if ((mode === 'dark') !== dark) await theme(page);
      expect(await outlineStyle(chip), mode).toBe('dashed');
    }

    await chip.click();
    await page.locator('#card-status-popover [data-status=done]').click();
    await expect(chip).not.toHaveClass(/is-derived/);
    await expect(chip).toHaveAttribute('aria-label', /\(đặt tay\)/);
    await page.mouse.move(2, 400);
    for (const mode of ['dark', 'light']) {
      const dark = (await page.locator('html').getAttribute('data-theme')) === 'dark';
      if ((mode === 'dark') !== dark) await theme(page);
      expect(await outlineStyle(chip), mode).toBe('none');
    }
  });

  test('F07: a note chip on the legacy Timeline is not outlined', async ({ page }) => {
    await openProject(page, LEGACY, 'timeline.json');
    const chip = entry(page, 'task-01').locator('button.timeline-status-chip');
    await expect(chip).toBeVisible();
    expect(await outlineStyle(chip)).toBe('none');
  });

  test('P1: a group node shows the pencil, not focusable by Tab, plus a palette button; a note keeps its colour button', async ({
    page,
  }) => {
    await openProject(page, GROUPS, 'timeline-groups.json');
    const group = node(page, BEDROOM);
    const pencil = group.locator('button.timeline-edit');
    await expect(pencil).toBeVisible();
    await expect(pencil).toHaveAttribute('data-timeline-action', 'group-edit');
    await expect(pencil).toHaveAttribute('tabindex', '-1');
    const palette = group.locator('button.timeline-color');
    await expect(palette).toHaveCount(1);
    await expect(palette).toHaveAttribute('data-timeline-action', 'group-color');

    await group.locator('button.timeline-group-title').focus();
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Tab');
      await expect(pencil).not.toBeFocused();
    }

    await pencil.click();
    await expect(page.locator('dialog[open]:has(.group-editor-count)').first()).toBeVisible();
    await page.keyboard.press('Escape');

    await page.goto('/');
    await openProject(page, LEGACY, 'timeline.json');
    const note = entry(page, 'task-01');
    await expect(note.locator('button.timeline-color')).toHaveCount(1);
    await expect(note.locator('button.timeline-edit')).toHaveCount(0);
  });

  for (const [lang, kind, empty] of [
    ['vi', 'Nhóm', 'Chưa có tài liệu.'],
    ['en', 'Group', 'No content yet.'],
  ]) {
    test(`P2: group Detail shows the kind label and the empty text (${lang})`, async ({ page }) => {
      await openProject(page, GROUPS, 'timeline-groups.json');
      await locale(page, lang);
      await node(page, BEDROOM).locator('button.timeline-open').click();
      await expect(groupDetail(page)).toBeVisible();
      await expect(groupDetail(page).locator('.panel-kind')).toHaveText(kind);
      await expect(groupDetail(page).locator('.markdown .muted')).toContainText(empty);
    });
  }

  test('P3: after Undo or Redo empties its stack, focus moves to the other history button', async ({
    page,
  }) => {
    await openProject(page, LEGACY, 'timeline.json');
    const undo = page.locator('.history-buttons [data-action=undo]');
    const redo = page.locator('.history-buttons [data-action=redo]');
    for (const id of ['task-01', 'task-02']) {
      await entry(page, id).locator('button.timeline-color').click();
      await page.locator('#card-color-popover [data-swatch=blue]').click();
      await expect(page.locator('#card-color-popover')).not.toBeVisible();
    }
    await expect(undo).toBeEnabled();

    await undo.focus();
    while (await undo.isEnabled()) {
      await undo.click();
      await expect(redo).toBeEnabled();
    }
    await expect(undo).toBeDisabled();
    await expect(redo).toBeFocused();

    while (await redo.isEnabled()) {
      await redo.click();
      await expect(undo).toBeEnabled();
    }
    await expect(redo).toBeDisabled();
    await expect(undo).toBeFocused();
  });

  for (const size of [
    { width: 1440, height: 900 },
    { width: 1000, height: 800 },
  ]) {
    test(`P4: the last Timeline card is not covered by the ChatGPT launcher at ${size.width}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await openProject(page, LEGACY, 'timeline.json');
      await page.locator('#project-menu > summary').click();
      await page.locator('#chatgpt-visible').check();
      await page.locator('#project-menu > summary').click();
      const launcher = page.locator('#chatgpt-launcher');
      await expect(launcher).toBeVisible();

      const track = page.locator('#timeline-view .timeline-track');
      await track.hover();
      await page.mouse.wheel(0, 20000);
      await expect
        .poll(() => track.evaluate((el) => el.scrollWidth - el.clientWidth - el.scrollLeft))
        .toBeLessThan(2);
      const last = page
        .locator('#timeline-view li.timeline-entry')
        .last()
        .locator('.timeline-card');
      await expect(last).toBeInViewport();
      const a = await last.boundingBox();
      const b = await launcher.boundingBox();
      const overlaps =
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      expect(overlaps, JSON.stringify({ card: a, launcher: b })).toBe(false);
    });
  }

  test('legacy Timeline: choosing an unscheduled note via header search opens the unscheduled list', async ({
    page,
  }) => {
    await openProject(page, LEGACY, 'timeline.json');
    const unscheduled = page.locator('details.timeline-unscheduled');
    await expect(unscheduled.locator('summary')).toBeVisible();
    await expect(unscheduled).toHaveJSProperty('open', false);

    const field = page.locator('#search');
    if (await field.isVisible()) await field.click();
    else await page.locator('[data-action=search]').click();
    await page.locator('#search').fill('Task 32');
    const option = page.locator('#card-list .card-row[data-card-id="task-32"]');
    await expect(option).toBeVisible();
    await option.click();
    await expect(page.locator('#detail-panel')).toBeVisible();
    await page.locator('[data-action=close]').click();
    await expect(page.locator('#detail-panel')).not.toBeVisible();
    await expect(unscheduled).toHaveJSProperty('open', true);
    await expect(unscheduled.locator('[data-card-id="task-32"]').first()).toBeVisible();
  });
});
