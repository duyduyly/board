import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { locale } from './ui-driver.mjs';

const normal = (text) => text.replace(/\r\n/g, '\n');

const MENU_ITEMS = [
  {
    action: 'restructure-prompt',
    asset: 'assets/data/project-restructure-prompt.md',
    marker: 'card-atlas:groups',
    labels: {
      vi: 'Sao chép prompt: sắp xếp lại theo best practice',
      en: 'Copy prompt: restructure with best practices',
    },
  },
  {
    action: 'timeline-prompt',
    asset: 'assets/data/project-timeline-prompt.md',
    marker: 'card-atlas:timeline',
    labels: {
      vi: 'Sao chép prompt: sắp xếp lại có Timeline',
      en: 'Copy prompt: restructure with a Timeline',
    },
  },
];
const TOASTS = { vi: 'Đã sao chép prompt', en: 'Prompt copied' };

for (const lang of ['vi', 'en'])
  for (const { action, asset, marker, labels } of MENU_ITEMS) {
    test('the ? menu copies the ' + action + ' (' + lang + ')', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.goto('/?examples=all');
      if (lang !== 'vi') await locale(page, lang);
      await page.locator('#quick-help').click();
      const item = page.locator('[data-action=' + action + ']');
      await expect(item).toBeVisible();
      await expect(item).toHaveText(labels[lang]);
      await item.click();
      await expect(page.locator('#toast')).toContainText(TOASTS[lang]);
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(normal(copied)).toBe(normal(await readFile(asset, 'utf8')));
      expect(copied).toContain(marker);
    });
  }
