import { test, expect } from '@playwright/test';

async function openPopup(page) {
  await page.goto('/?examples=all');
  await page.locator('[data-template=architecture]').click();
  await page.locator('.graph-card[data-id=card-user-service] h3').click();
  await expect(page.locator('#card-overview-editor')).toBeVisible();
}
async function openDocked(page) {
  await page.goto('/?examples=all');
  await page.locator('[data-template=personal]').click();
  await page.locator('#quick-help').click();
  await page.locator('[data-action=inspector]').click();
  await page.locator('.graph-card').first().locator('h3').click();
  await expect(page.locator('#overview-text')).toBeVisible();
}
const title = (page) =>
  page.evaluate(async () => {
    const { store } = await import('/assets/js/app.js');
    return store.project.cards[0].title;
  });

for (const [mode, open] of [
  ['popup', openPopup],
  ['docked', openDocked],
])
  test(`Escape in the overview editor is guarded when dirty [${mode}]`, async ({ page }) => {
    await open(page);
    const text = page.locator('#overview-text');
    const editor = page.locator('#card-overview-editor');
    const before = await text.inputValue();
    await text.fill(before + ' edited');
    await page.keyboard.press('Escape');
    await expect(page.locator('#modal')).toBeVisible();
    await page.locator('#modal [data-choice=cancel]').click();
    await expect(editor).toBeVisible();
    await expect(text).toHaveValue(before + ' edited');
    await expect(text).toBeFocused();
    await page.keyboard.press('Escape');
    await page.locator('#modal [data-choice=discard]').click();
    await expect(editor).toBeHidden();
    if (mode === 'popup')
      await expect(page.locator('.graph-card[data-id=card-user-service] h3')).not.toContainText(
        'edited',
      );
    else expect(await title(page)).not.toContain('edited');
  });

for (const [mode, open] of [
  ['popup', openPopup],
  ['docked', openDocked],
])
  test(`Escape closes a clean overview editor immediately [${mode}]`, async ({ page }) => {
    await open(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#card-overview-editor')).toBeHidden();
    await expect(page.locator('#modal')).toBeHidden();
  });
