import { test, expect } from '@playwright/test';
import { speechStubScript } from './speech-stub.mjs';
import { locale } from './ui-driver.mjs';

// Playback through the visible speaker button only; the synthesis API is replaced by the stub in
// tests/speech-stub.mjs so no real audio plays.

const PIXEL =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SPEECH = 'card-atlas:speech';

const card = (id, x, y, extensions) => ({
  id,
  title: id,
  summary: `${id} summary`,
  content: `# ${id}`,
  position: { x, y },
  size: { width: 240, height: 150 },
  extensions,
});
const text = (id, x, y, speech, extra = {}) =>
  card(id, x, y, {
    'card-atlas:node': { kind: 'text' },
    ...(speech ? { [SPEECH]: speech } : {}),
    ...extra,
  });

const project = (extensions = {}) => ({
  version: '1.0',
  metadata: { title: 'Speech playback' },
  cards: [
    text('word', 40, 40, { text: 'Hello there', lang: 'en-GB', rate: 0.8 }),
    card('photo', 340, 40, {
      'card-atlas:node': { kind: 'image', coverImageId: 'cover' },
      'card-atlas:images': { cover: { name: 'c.png', mimeType: 'image/png', data: PIXEL } },
      [SPEECH]: { text: 'A photo' },
    }),
    text('locked', 640, 40, { text: 'Pinned word' }, { 'card-atlas:metadata': { pinned: true } }),
    text('silent', 40, 260, null),
    text('extra', 340, 260, { text: 'Delete me' }),
  ],
  relations: [],
  extensions,
});

const speaker = (page, id) => page.locator(`.graph-card[data-id="${id}"] .card-speak`);
const spoken = (page) => page.evaluate(() => window.__speech.spoken);

async function load(page, data = project(), stub = { mode: 'local' }) {
  await page.addInitScript(speechStubScript, stub);
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'speech.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.locator('[data-choice=apply]').click();
  await expect(page.locator('.graph-card')).not.toHaveCount(0);
  if (await page.locator('[data-map-view=timeline][aria-pressed=true]').count())
    await page.locator('[data-map-view=card]').click();
  await page.locator('[data-action=fit]').click();
}

const expectSpeaking = (page, id, on) =>
  expect(speaker(page, id)).toHaveAttribute('aria-pressed', String(on));

test('click on a text note speaks its value, a second click stops, labels follow the state', async ({
  page,
}) => {
  await load(page);
  const button = speaker(page, 'word');
  await expect(button).toBeVisible();
  await expect(speaker(page, 'silent')).toBeHidden();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(button).toHaveAttribute('aria-label', 'Nghe phát âm');

  await button.click();
  await expectSpeaking(page, 'word', true);
  await expect(button).toHaveAttribute('aria-label', 'Nghe phát âm');
  await expect(button).toHaveAttribute('title', 'Dừng đọc');
  expect(await spoken(page)).toEqual([
    { text: 'Hello there', lang: 'en-GB', rate: 0.8, voiceName: 'Stub US' },
  ]);
  // Neither selection, Detail nor drag side effects.
  await expect(page.locator('.graph-card.selected')).toHaveCount(0);
  await expect(page.locator('#detail-panel')).toBeHidden();

  await button.click();
  await expectSpeaking(page, 'word', false);
  await expect(button).toHaveAttribute('aria-label', 'Nghe phát âm');
  await expect(button).toHaveAttribute('title', 'Nghe phát âm');
});

test('image note speaks with default accent and rate; another note switches the speaker', async ({
  page,
}) => {
  await load(page);
  await speaker(page, 'photo').click();
  await expectSpeaking(page, 'photo', true);
  expect(await spoken(page)).toEqual([
    { text: 'A photo', lang: 'en-US', rate: 1, voiceName: 'Stub US' },
  ]);

  await speaker(page, 'word').click();
  await expectSpeaking(page, 'word', true);
  await expectSpeaking(page, 'photo', false);
  expect((await spoken(page)).map((s) => s.text)).toEqual(['A photo', 'Hello there']);
});

test('the end of an utterance resets the button', async ({ page }) => {
  await load(page);
  await speaker(page, 'word').click();
  await expectSpeaking(page, 'word', true);
  await page.evaluate(() => window.__speech.finish());
  await expectSpeaking(page, 'word', false);
});

test('double click on the speaker and a click on the body do not open Detail', async ({ page }) => {
  await load(page);
  await speaker(page, 'word').dblclick();
  await expect(page.locator('#detail-panel')).toBeHidden();
  const box = await page.locator('.graph-card[data-id="word"]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const before = box;
  await speaker(page, 'word').click();
  const after = await page.locator('.graph-card[data-id="word"]').boundingBox();
  expect(after).toEqual(before);
  await expect(page.locator('#detail-panel')).toBeHidden();
});

test('a pinned note can still be listened to', async ({ page }) => {
  await load(page);
  await speaker(page, 'locked').click();
  await expectSpeaking(page, 'locked', true);
  expect((await spoken(page))[0].text).toBe('Pinned word');
});

test('keyboard: Tab reaches the speaker, Enter and Space toggle, Escape stops and keeps focus', async ({
  page,
}) => {
  await load(page);
  await page.locator('.graph-card[data-id="word"]').focus();
  const button = speaker(page, 'word');
  for (let i = 0; i < 12 && !(await button.evaluate((el) => el === document.activeElement)); i++)
    await page.keyboard.press('Tab');
  await expect(button).toBeFocused();

  await page.keyboard.press('Enter');
  await expectSpeaking(page, 'word', true);
  await page.keyboard.press('Enter');
  await expectSpeaking(page, 'word', false);
  await page.keyboard.press('Space');
  await expectSpeaking(page, 'word', true);
  expect(await spoken(page)).toHaveLength(2);

  const selectedBefore = await page.locator('.graph-card.selected').count();
  await page.keyboard.press('Escape');
  await expectSpeaking(page, 'word', false);
  await expect(button).toBeFocused();
  // Escape spent on stopping speech does not also clear the selection.
  await expect(page.locator('.graph-card.selected')).toHaveCount(selectedBefore);
});

test('Escape closes an open status popover first; speech keeps playing', async ({ page }) => {
  await load(page);
  await speaker(page, 'word').click();
  await expectSpeaking(page, 'word', true);
  await page.locator('.graph-card[data-id="silent"] .card-status-chip').click();
  const popover = page.locator('#card-status-popover');
  await expect(popover).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popover).not.toBeVisible();
  await expectSpeaking(page, 'word', true);
});

test('Detail modal: Escape stops speech first, the next Escape closes through the guard', async ({
  page,
}) => {
  await load(page);
  await speaker(page, 'word').click();
  await expectSpeaking(page, 'word', true);
  await page.locator('.graph-card[data-id="word"] .card-open').click();
  await expect(page.locator('#detail-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expectSpeaking(page, 'word', false);
  await expect(page.locator('#detail-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#detail-panel')).toBeHidden();
});

test('switching to Mind Map stops speech and the speaker is gone there', async ({ page }) => {
  await load(page);
  await speaker(page, 'word').click();
  await expectSpeaking(page, 'word', true);
  await page.locator('[data-map-view=mind]').click();
  if (await page.locator('#mind-convert-root').isVisible())
    await page.locator('[data-choice=apply]').click();
  await expect(page.locator('[data-map-view=mind]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => Boolean(window.speechSynthesis) && window.__speech.active)).toBe(
    null,
  );
  await expect(page.locator('.card-speak:visible')).toHaveCount(0);
  await page.locator('[data-map-view=card]').click();
  await expectSpeaking(page, 'word', false);
});

test('opening the Timeline stops speech', async ({ page }) => {
  await load(page, project({ 'card-atlas:timeline': { version: 1 } }));
  await speaker(page, 'word').click();
  await expectSpeaking(page, 'word', true);
  await page.locator('[data-map-view=timeline]').click();
  await expect(page.locator('section#timeline-view')).toBeVisible();
  expect(await page.evaluate(() => window.__speech.active)).toBe(null);
  await page.locator('[data-map-view=card]').click();
  await expectSpeaking(page, 'word', false);
});

test('deleting the speaking note stops speech; Undo brings the note back idle', async ({
  page,
}) => {
  await load(page);
  await speaker(page, 'extra').click();
  await expectSpeaking(page, 'extra', true);
  await page.locator('.graph-card[data-id="extra"]').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('Delete');
  await expect(page.locator('.graph-card[data-id="extra"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.__speech.active)).toBe(null);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.graph-card[data-id="extra"]')).toHaveCount(1);
  await expectSpeaking(page, 'extra', false);
});

test('Undo that removes the speaking note stops speech', async ({ page }) => {
  await load(page);
  await page.locator('.graph-card[data-id="word"]').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('Control+d');
  await expect(page.locator('.graph-card')).toHaveCount(6);
  const copyId = await page.locator('.graph-card.selected').first().getAttribute('data-id');
  expect(copyId).not.toBe('word');
  await speaker(page, copyId).click();
  await expectSpeaking(page, copyId, true);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.graph-card')).toHaveCount(5);
  expect(await page.evaluate(() => window.__speech.active)).toBe(null);
});

test('Home stops speech', async ({ page }) => {
  await load(page);
  await speaker(page, 'word').click();
  await expectSpeaking(page, 'word', true);
  await page.locator('[data-action=home]').click();
  await expect(page.locator('#home-page')).toBeVisible();
  expect(await page.evaluate(() => window.__speech.active)).toBe(null);
});

test('locale switch while speaking keeps the state and relabels the button', async ({ page }) => {
  await load(page);
  await speaker(page, 'word').click();
  await locale(page, 'en');
  await expectSpeaking(page, 'word', true);
  await expect(speaker(page, 'word')).toHaveAttribute('aria-label', 'Listen');
  await expect(speaker(page, 'word')).toHaveAttribute('title', 'Stop speaking');
  await speaker(page, 'word').click();
  await expect(speaker(page, 'word')).toHaveAttribute('title', 'Listen');
});

test('an online-only voice is announced once, speech still plays', async ({ page }) => {
  await load(page, project(), { mode: 'remote' });
  await speaker(page, 'word').click();
  await expect(page.locator('#toast')).toContainText('giọng đọc trực tuyến');
  await expectSpeaking(page, 'word', true);
  await page.locator('#toast').evaluate((el) => (el.hidden = true));
  await speaker(page, 'word').click();
  await speaker(page, 'photo').click();
  await expectSpeaking(page, 'photo', true);
  await expect(page.locator('#toast')).toBeHidden();
  expect(await spoken(page)).toHaveLength(2);
});

test('no installed voice shows a message and leaves the button idle', async ({ page }) => {
  await load(page, project(), { mode: 'none' });
  await speaker(page, 'word').click();
  await expect(page.locator('#toast')).toContainText('chưa cài giọng đọc');
  await expectSpeaking(page, 'word', false);
  expect(await spoken(page)).toEqual([]);
});

test('an unsupported browser shows a message and the button stays idle', async ({ page }) => {
  await load(page, project(), { mode: 'unsupported' });
  await speaker(page, 'word').click();
  await expect(page.locator('#toast')).toContainText('không hỗ trợ đọc');
  await expectSpeaking(page, 'word', false);
});
