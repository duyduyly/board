import { test, expect } from '@playwright/test';
import { speechStubScript } from './speech-stub.mjs';

// E078 / T10: the card speaker on Note Board notes. Only visible controls are driven; the sole stub
// is speechSynthesis (tests/speech-stub.mjs). Geometry of notes with speech must equal the same notes
// without it (CA-UI-03) and the speaker must not collide with the other strip content.

const PIXEL =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
// Valid PNG signature (so import accepts it) followed by garbage: the browser cannot decode it.
const NOT_AN_IMAGE = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('not really png data'),
]).toString('base64');
const LISTEN = { vi: /nghe|đọc/i, en: /^listen$/i };
const MIN_DATE_CHIP_WIDTH = 30;
const SPEECH = (text) => ({ 'card-atlas:speech': { text } });

const card = (id, x, y, width, height, node, extra = {}) => ({
  id,
  title: `Title ${id}`,
  summary: `Summary of ${id}`,
  content: `# ${id}`,
  position: { x, y },
  size: { width, height },
  extensions: { 'card-atlas:node': node, ...extra },
});
const image = (id, data = PIXEL) => ({
  'card-atlas:images': { [id]: { name: `${id}.png`, mimeType: 'image/png', data } },
});
const shaped = (shape) => ({
  'card-atlas:appearance': { shape, sizeMode: 'manual' },
});

// speech: the card ids that carry a speaker; the same layout is also built with speech stripped.
const buildProject = (withSpeech) => {
  const s = (id, text = `Say ${id}`) => (withSpeech ? SPEECH(text) : {});
  return {
    version: '1.0',
    metadata: { title: 'Speech canvas' },
    cards: [
      card('text', 40, 40, 240, 140, { kind: 'text' }, s('text')),
      card(
        'image',
        320,
        40,
        240,
        180,
        { kind: 'image', coverImageId: 'cover' },
        { ...image('cover'), ...s('image') },
      ),
      card(
        'imgtext',
        600,
        40,
        260,
        200,
        { kind: 'image-text', coverImageId: 'cover' },
        { ...image('cover'), ...s('imgtext') },
      ),
      card(
        'broken',
        900,
        40,
        240,
        180,
        { kind: 'image', coverImageId: 'cover' },
        { ...image('cover', NOT_AN_IMAGE), ...s('broken') },
      ),
      card('smalltext', 40, 300, 120, 80, { kind: 'text' }, s('smalltext')),
      card(
        'smallimage',
        200,
        300,
        140,
        120,
        { kind: 'image', coverImageId: 'cover' },
        { ...image('cover'), ...s('smallimage') },
      ),
      card(
        'pinned',
        380,
        300,
        220,
        140,
        { kind: 'text' },
        { 'card-atlas:metadata': { pinned: true }, ...s('pinned') },
      ),
      card('paper', 640, 300, 240, 160, { kind: 'card' }, s('paper')),
      card(
        'diamond',
        920,
        300,
        220,
        160,
        { kind: 'card' },
        { ...shaped('diamond'), ...s('diamond') },
      ),
      card('circle', 40, 520, 180, 180, { kind: 'card' }, { ...shaped('circle'), ...s('circle') }),
      card('silent', 280, 520, 240, 140, { kind: 'text' }),
      card(
        'fit',
        560,
        520,
        240,
        140,
        { kind: 'text' },
        {
          'card-atlas:appearance': { sizeMode: 'fit' },
          ...s('fit', 'A rather long sentence that the fitted note should wrap over several lines'),
        },
      ),
    ],
    relations: [],
  };
};
const SPEAKING = [
  'text',
  'image',
  'imgtext',
  'broken',
  'smalltext',
  'smallimage',
  'pinned',
  'paper',
  'diamond',
  'circle',
  'fit',
];

async function load(page, withSpeech = true, mode = 'local') {
  await page.addInitScript(speechStubScript, { mode });
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'speech.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(buildProject(withSpeech))),
  });
  await page.locator('[data-choice=apply]').click();
  await expect(page.locator('.graph-card')).not.toHaveCount(0);
  await page.locator('[data-action=fit]').click();
}

const speaker = (page, id) => page.locator(`.graph-card[data-id=${id}] .card-speak`);

// Card rect and model size (read-only), every strip child rect, all in px.
const geometry = (page) =>
  page.evaluate(async () => {
    const { adapter, store } = await import('/assets/js/app.js');
    const out = {};
    for (const c of store.project.cards) {
      const el = adapter.cards.get(c.id);
      const r = el.getBoundingClientRect();
      out[c.id] = { w: r.width, h: r.height, size: c.size };
    }
    return out;
  });

const rect = async (locator) => {
  if ((await locator.count()) === 0 || !(await locator.first().isVisible())) return null;
  return locator.first().boundingBox();
};
const intersects = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.describe('card speaker (Note Board)', () => {
  test('is visible only on notes with speech and names itself', async ({ page }) => {
    await load(page);
    for (const id of SPEAKING) await expect(speaker(page, id), id).toBeVisible();
    await expect(page.locator('.graph-card[data-id=silent] .card-speak')).toBeHidden();
    await expect(speaker(page, 'text')).toHaveAttribute('aria-label', LISTEN.vi);
    await expect(speaker(page, 'text')).toHaveAttribute('aria-pressed', 'false');
  });

  test('broken image note keeps its failed status and a speaker', async ({ page }) => {
    await load(page);
    await expect(page.locator('.graph-card[data-id=broken] .node-image-status')).toBeVisible();
    await expect(speaker(page, 'broken')).toBeVisible();
  });

  test('click speaks the stored text, toggles aria-pressed and stops', async ({ page }) => {
    await load(page);
    const button = speaker(page, 'text');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => window.__speech.spoken.map((s) => s.text))).toEqual([
      'Say text',
    ]);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => window.__speech.spoken.length)).toBe(1);
  });

  test('keyboard activates the speaker without opening Detail', async ({ page }) => {
    await load(page);
    const button = speaker(page, 'paper');
    await page.keyboard.press('Shift');
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await page.keyboard.press('Space');
    await expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  test('starting another note stops the first', async ({ page }) => {
    await load(page);
    await speaker(page, 'text').click();
    await speaker(page, 'paper').click();
    await expect(speaker(page, 'text')).toHaveAttribute('aria-pressed', 'false');
    await expect(speaker(page, 'paper')).toHaveAttribute('aria-pressed', 'true');
  });

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1000, height: 800 },
  ])
    test(`speaker does not collide with strip content at ${viewport.width}x${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await load(page);
      const others = [
        'h3',
        '.card-summary',
        '.node-image-frame',
        '.card-created-date',
        '.card-status-chip',
        '.card-pin',
      ];
      for (const id of SPEAKING) {
        const box = await rect(speaker(page, id));
        expect(box, `${id} speaker box`).not.toBeNull();
        for (const selector of others) {
          const other = await rect(page.locator(`.graph-card[data-id=${id}] ${selector}`));
          if (other) expect(intersects(box, other), `${id} speaker vs ${selector}`).toBe(false);
        }
      }
    });

  test('a date chip is never squeezed to a truncated stub beside the speaker', async ({ page }) => {
    await load(page);
    for (const id of SPEAKING) {
      const date = page.locator(`.graph-card[data-id=${id}] .card-created-date`);
      if (!(await date.isVisible())) continue;
      // A chip narrower than a few characters renders as a lone "3" with an ellipsis.
      const width = await date.evaluate((el) => el.clientWidth);
      expect(width, `${id} date chip width`).toBeGreaterThanOrEqual(MIN_DATE_CHIP_WIDTH);
      const box = await rect(date);
      const button = await rect(speaker(page, id));
      expect(intersects(box, button), `${id} date vs speaker`).toBe(false);
    }
    // The narrow notes yield their read-only date instead of showing one character.
    await expect(page.locator('.graph-card[data-id=smalltext] .card-created-date')).toBeHidden();
    await expect(speaker(page, 'smalltext')).toBeVisible();
  });

  test('speech does not change card boxes or model sizes (Fit included)', async ({
    page,
    browser,
  }) => {
    await load(page, true);
    const withSpeech = await geometry(page);
    const plain = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await load(plain, false);
    const without = await geometry(plain);
    await plain.close();
    expect(Object.keys(withSpeech)).toEqual(Object.keys(without));
    for (const id of Object.keys(without)) {
      expect(withSpeech[id].size, `${id} model size`).toEqual(without[id].size);
      expect(withSpeech[id].w, `${id} width`).toBeCloseTo(without[id].w, 1);
      expect(withSpeech[id].h, `${id} height`).toBeCloseTo(without[id].h, 1);
    }
  });

  test('absent in Mind Map', async ({ page }) => {
    await load(page);
    await page.locator('[data-map-view="mind"]').click();
    if (await page.locator('#mind-convert-root').isVisible())
      await page.locator('[data-choice=apply]').click();
    await expect(page.locator('[data-map-view="mind"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.card-speak:visible')).toHaveCount(0);
  });

  test('tooltip follows the locale, also while speaking', async ({ page }) => {
    await load(page);
    await page.locator('#locale').selectOption('en');
    await expect(speaker(page, 'text')).toHaveAttribute('aria-label', LISTEN.en);
    await expect(speaker(page, 'text')).toHaveAttribute('title', 'Listen');
    await speaker(page, 'text').click();
    await expect(speaker(page, 'text')).toHaveAttribute('title', 'Stop speaking');
    await page.locator('#locale').selectOption('vi');
    // The accessible name stays stable while speaking; aria-pressed and the tooltip carry the state.
    await expect(speaker(page, 'text')).toHaveAttribute('aria-label', LISTEN.vi);
    await expect(speaker(page, 'text')).toHaveAttribute('aria-pressed', 'true');
    await expect(speaker(page, 'text')).toHaveAttribute('title', /dừng/i);
  });

  for (const theme of ['light', 'dark'])
    test(`icon is distinguishable and focus is visible in ${theme}`, async ({ page }) => {
      await load(page);
      const root = page.locator('html');
      if ((await root.getAttribute('data-theme')) !== theme)
        await page.locator('#theme-toggle').click();
      await expect(root).toHaveAttribute('data-theme', theme);
      const button = speaker(page, 'text');
      const style = () =>
        button.evaluate((el) => {
          const s = window.getComputedStyle(el);
          return {
            color: s.color,
            bg: s.backgroundColor,
            outline: s.outlineStyle,
            width: s.outlineWidth,
          };
        });
      const idle = await style();
      expect(idle.color).not.toBe(idle.bg);
      await page.keyboard.press('Shift');
      await button.focus();
      const focused = await style();
      expect(focused.outline).not.toBe('none');
      expect(parseFloat(focused.width)).toBeGreaterThan(0);
    });
});
