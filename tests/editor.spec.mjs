import { discardDraft } from './ui-driver.mjs';
import { applyAndContinue } from './ui-driver.mjs';
import { openSearch } from './ui-driver.mjs';
import { projectAction, locale, theme, view, openRow, exportMenuAction } from './ui-driver.mjs';
import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const example = await fs.readFile('assets/data/example.json', 'utf8');
const legacyEnglish = (
  await fs.readFile('tests/fixtures/english-endings-legacy.json', 'utf8')
).trim();
async function sample(page) {
  await page.goto('/?examples=all');
  await page.locator('[data-action=example]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
}
const READER = 'iframe.html-document-frame';
const EDITOR_FRAME = '#block-editor .gjs-frame';
const SUBMIT = '#panel-body [type=submit]';
// Detail edit tab is the GrapesJS block editor; HTML source mode is the visible way to enter markup.
async function openEditTab(page) {
  await page.locator('#panel-tabs button').nth(1).click();
  await expect(page.locator('[data-editor-mode=visual]')).toBeEnabled();
}
async function setDocumentHtml(page, html) {
  await page.locator('[data-editor-mode=html]').click();
  await page.locator('[data-editor-source]').fill(html);
  await page.locator('[data-editor-mode=visual]').click();
  await expect(page.frameLocator(EDITOR_FRAME).locator('body')).not.toBeEmpty();
}
const committedContent = (page, id = 'card-user-service') =>
  page.evaluate(async (cardId) => {
    const { store } = await import('/assets/js/app.js');
    return store.project.cards.find((c) => c.id === cardId).content;
  }, id);
async function openLastRelation(page) {
  const point = await page.evaluate(async () => {
    const { adapter } = await import('/assets/js/app.js');
    return adapter.cy.edges().last().renderedMidpoint();
  });
  const rect = await page.locator('#canvas-region').boundingBox();
  await page.mouse.click(rect.x + point.x, rect.y + point.y);
  await expect(page.locator('input[name=label]')).toBeVisible();
}
const IMAGE_INPUT =
  '#block-editor input[type=file][accept^="image/"]:not([data-image-replace-file])';
async function selectService(page) {
  await openRow(page, page.locator('.card-row[data-card-id="card-user-service"]'));
  await expect(page.locator('#panel-title')).toHaveText('User Service');
}
async function exportData(page) {
  const downloadPromise = page.waitForEvent('download');
  // A docked Detail (Format tab, relation editor) hides its own tools; use the toolbar menu then.
  if (await page.locator('#detail-panel.inspector-docked').isVisible())
    await exportMenuAction(page, 'export');
  else await projectAction(page, 'export');
  const d = await downloadPromise;
  return JSON.parse(await fs.readFile(await d.path(), 'utf8'));
}

test('primary screen, documentation and vi/en without content changes', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await sample(page);
  await selectService(page);
  const diagram = page.frameLocator(READER).locator('figure.board-mermaid svg');
  await expect(diagram).toBeVisible();
  await expect(diagram).toContainText('User Service');
  await expect(page.locator('#relations-list')).toContainText('Quan hệ đi vào');
  const a = await exportData(page);
  await locale(page, 'en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Overview', exact: true })).toBeVisible();
  const b = await exportData(page);
  expect(a).toEqual(b);
  await page.screenshot({ path: 'planning/design/editor-browser.png' });
  expect(errors).toEqual([]);
});

test('editor draft guard cancel/discard and Apply use the global language', async ({ page }) => {
  await sample(page);
  await selectService(page);
  await openEditTab(page);
  await setDocumentHtml(page, '<p>Changed Service</p>');
  await expect(page.locator('#detail-locale')).toHaveCount(0);
  await openRow(page, page.locator('.card-row[data-card-id="card-database"]'));
  await expect(page.locator('#modal')).toBeVisible();
  await expect(page.locator('#modal-locale')).toHaveCount(0);
  await expect(page.locator('#modal')).toContainText('Giữ các chỉnh sửa?');
  await page.locator('[data-choice=cancel]').click();
  await expect(page.frameLocator(EDITOR_FRAME).locator('p')).toHaveText('Changed Service');
  await applyAndContinue(page, page.getByRole('button', { name: 'Áp dụng', exact: true }));
  expect(await committedContent(page)).toContain('Changed Service');
  await projectAction(page, 'undo');
  expect(await committedContent(page)).not.toContain('Changed Service');
});

test('drag card one undo, duplicate and cascade deletion', async ({ page }) => {
  await sample(page);
  const c = page.locator('.graph-card[data-id="card-user-api"]');
  const box = await c.boundingBox();
  const before = await exportData(page);
  await page.mouse.move(box.x + 5, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 95, { steps: 8 });
  await page.mouse.up();
  const moved = await exportData(page);
  expect(moved.cards[0].position).not.toEqual(before.cards[0].position);
  await projectAction(page, 'undo');
  const restored = await exportData(page);
  expect(restored.cards).toEqual(before.cards);
  await c.locator('.card-open').click();
  await openEditTab(page);
  await page.locator('#duplicate').click();
  await expect(page.locator('.graph-card')).toHaveCount(5);
  await page.locator('#delete').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
  await projectAction(page, 'undo');
  await expect(page.locator('.graph-card')).toHaveCount(5);
});

test('connector empty drop creates card and relation atomically', async ({ page }) => {
  await sample(page);
  await selectService(page);
  await page.locator('[data-action=close]').click();
  const connector = page.locator('.graph-card[data-id="card-user-service"] .connector');
  const box = await connector.boundingBox();
  const canvas = await page.locator('#canvas-region').boundingBox();
  await page.mouse.move(box.x + 9, box.y + 9);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + 90, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.graph-card')).toHaveCount(5);
  const p = await exportData(page);
  expect(p.relations).toHaveLength(3);
  await projectAction(page, 'undo');
  await expect(page.locator('.graph-card')).toHaveCount(4);
  const restored = await exportData(page);
  expect(restored.relations).toHaveLength(2);
});

test('invalid import preserves active project and valid import round-trip', async ({ page }) => {
  await sample(page);
  await page
    .locator('#file-input')
    .setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await expect(page.locator('#modal')).toContainText('Cú pháp JSON');
  await expect(page.locator('[data-choice=apply]')).toBeDisabled();
  await page.locator('[data-choice=cancel]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
  const p = await exportData(page);
  await page.locator('#file-input').setInputFiles({
    name: 'good.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await expect(page.locator('#modal')).toContainText('Xem trước');
  await page.locator('[data-choice=apply]').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  const restored = await exportData(page);
  expect(restored).toEqual(p);
});

test('applied export keeps draft; replacement cancel retains work', async ({ page }) => {
  await sample(page);
  await selectService(page);
  await openEditTab(page);
  await setDocumentHtml(page, '<h1>Unsaved Draft</h1>');
  const dl = page.waitForEvent('download');
  await projectAction(page, 'export');
  await page.locator('[data-choice=applied]').click();
  await dl;
  await expect(page.frameLocator(EDITOR_FRAME).locator('h1')).toHaveText('Unsaved Draft');
  await projectAction(page, 'new');
  await page.locator('[data-choice=cancel]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
  await applyAndContinue(page, page.getByRole('button', { name: 'Áp dụng', exact: true }));
  await projectAction(page, 'new');
  await page.locator('[data-choice=cancel]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
});

test('HTML safety, invalid Mermaid and no external requests', async ({ page, baseURL }) => {
  const external = [];
  const origin = new URL(baseURL).origin;
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith('blob:')) external.push(r.url());
  });
  await sample(page);
  await selectService(page);
  await openEditTab(page);
  const before = await committedContent(page);
  await setDocumentHtml(
    page,
    '<h1>Safe</h1><script>window.hacked=true</script><p><a href="javascript:alert(1)">evil</a></p>',
  );
  // Active content is refused at the editor: Apply stays disabled and nothing is committed.
  await expect(page.locator(SUBMIT)).toBeDisabled();
  expect(await committedContent(page)).toBe(before);
  await setDocumentHtml(
    page,
    '<h1>Safe</h1><pre><code class="language-mermaid">not a diagram</code></pre>',
  );
  await applyAndContinue(page, page.getByRole('button', { name: 'Áp dụng', exact: true }));
  await page.getByRole('button', { name: 'Tổng quan', exact: true }).click();
  const reader = page.frameLocator(READER);
  await expect(reader.locator('h1')).toHaveText('Safe');
  await expect(reader.locator('p.board-mermaid-status')).toContainText('Không vẽ được');
  await expect(reader.locator('script')).toHaveCount(0);
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
  expect(external).toEqual([]);
  expect(
    await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length })),
  ).toEqual({ local: 0, session: 0 });
});

test('search, keyboard input isolation, panel resize, desktop notice', async ({ page }) => {
  await sample(page);
  await openSearch(page);
  await page.locator('#search').fill('storage');
  await expect(page.locator('.card-row')).toHaveCount(1);
  await openRow(page, page.locator('.card-row'));
  await expect(page.locator('#panel-title')).toHaveText('Database');
  await openEditTab(page);
  await page.locator('[data-editor-mode=html]').click();
  await page.locator('[data-editor-source]').focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('.graph-card')).toHaveCount(4);
  await page.locator('[data-action=expand]').click();
  expect((await page.locator('#detail-panel').boundingBox()).width).toBe(1440);
  await page.setViewportSize({ width: 390, height: 844 });
  // The compact workspace replaced the desktop-only notice: it never shows and the page does not overflow.
  await expect(page.locator('.mobile-notice')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('Format Guide example/schema downloads keep dirty state', async ({ page }) => {
  await sample(page);
  await selectService(page);
  await openEditTab(page);
  await setDocumentHtml(page, '<p>changed</p>');
  await applyAndContinue(page, page.getByRole('button', { name: 'Áp dụng', exact: true }));
  await projectAction(page, 'format');
  const d = page.waitForEvent('download');
  await page.locator('#schema-download').click();
  const schema = JSON.parse(await fs.readFile(await (await d).path(), 'utf8'));
  expect(schema.properties.version.const).toBe('1.0');
  await page.locator('[data-choice=cancel]').click();
  await expect(page.locator('#save-state')).toContainText('Chưa xuất');
});

test('connector drag, relation editor endpoints and style, self-loop rejected', async ({
  page,
}) => {
  await sample(page);
  await selectService(page);
  await page.locator('[data-action=close]').click();
  const source = await page.locator('[data-id=card-user-service] .connector').boundingBox();
  const target = await page.locator('[data-id=card-database]').boundingBox();
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 });
  await page.mouse.up();
  const data = await exportData(page);
  expect(data.relations).toHaveLength(3);
  await projectAction(page, 'fit');
  await openLastRelation(page);
  await page.locator('input[name=label]').fill('optional');
  await page.locator('select[name=line]').selectOption('dashed');
  await page.locator('select[name=arrow]').selectOption('both');
  // Apply closes the relation editor; it is reopened from the edge, like a user would.
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await expect(page.locator('#detail-panel')).not.toBeVisible();
  const edited = await exportData(page);
  expect(edited.relations.at(-1).style).toMatchObject({ line: 'dashed', arrow: 'both' });
  await openLastRelation(page);
  await page.locator('select[name=target]').selectOption(edited.relations.at(-1).source);
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await expect(page.locator('.form-errors')).toContainText('chính note');
  await discardDraft(page);
  await page.locator('#delete').click();
  expect((await exportData(page)).relations).toHaveLength(2);
});

test('normalization warning, dirty state and beforeunload only for content', async ({ page }) => {
  await page.goto('/?examples=all');
  await page.locator('#file-input').setInputFiles({
    name: 'minimal.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ version: '1.0', cards: [{ id: 'a', title: 'A' }], relations: [] }),
    ),
  });
  await expect(page.locator('#modal')).toContainText('Đã bổ sung');
  await page.locator('[data-choice=apply]').click();
  await expect(page.locator('#save-state')).toContainText('Chưa xuất');
  expect(
    await page.evaluate(
      () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ),
  ).toBe(true);
  await exportData(page);
  expect(
    await page.evaluate(
      () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ),
  ).toBe(false);
  await page.locator('[data-action=zoom-in]').click();
  await expect(page.locator('#save-state')).toContainText('góc nhìn');
  expect(
    await page.evaluate(
      () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ),
  ).toBe(false);
});

test('English workflow import, edit, search and export guards', async ({ page }) => {
  await page.goto('/?examples=all');
  await locale(page, 'en');
  await page.locator('#file-input').setInputFiles({
    name: 'example.json',
    mimeType: 'application/json',
    buffer: Buffer.from(example),
  });
  await expect(page.locator('#modal')).toContainText('Import preview');
  await page.getByRole('button', { name: 'Apply import', exact: true }).click();
  await openSearch(page);
  await page.locator('#search').fill('storage');
  await openRow(page, page.locator('.card-row'));
  await openEditTab(page);
  await setDocumentHtml(page, '<p>Database Updated</p>');
  await applyAndContinue(page, page.getByRole('button', { name: 'Apply', exact: true }));
  await expect(page.locator('#save-state')).toContainText('Unsaved changes');
  await setDocumentHtml(page, '<h1>New English Draft</h1>');
  await projectAction(page, 'export');
  await expect(page.locator('#modal')).toContainText('Export with unapplied edits?');
  await page.locator('#modal').getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.frameLocator(EDITOR_FRAME).locator('h1')).toHaveText('New English Draft');
  await discardDraft(page);
  const data = await exportData(page);
  expect(data.cards.find((c) => c.id === 'card-database').content).toContain('Database Updated');
  await expect(page.locator('#save-state')).toContainText('Export initiated');
});

test('wheel zoom and Space drag pan preserve card data', async ({ page }) => {
  await sample(page);
  const initial = await exportData(page);
  const canvas = await page.locator('#canvas-region').boundingBox();
  await page.mouse.move(canvas.x + 80, canvas.y + 50);
  await page.mouse.wheel(0, -100);
  await expect
    .poll(async () => parseFloat(await page.locator('#zoom-value').textContent()))
    .not.toBe(Math.round(initial.canvas.zoom * 100));
  await page.keyboard.down('Space');
  await page.mouse.down();
  await page.mouse.move(canvas.x + 160, canvas.y + 100, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Space');
  const updated = await exportData(page);
  expect(updated.cards).toEqual(initial.cards);
  expect(updated.canvas).not.toEqual(initial.canvas);
});

test('failed export preserves dirty and Escape cancels connector creation', async ({ page }) => {
  await sample(page);
  await selectService(page);
  await openEditTab(page);
  await setDocumentHtml(page, '<p>Must keep</p>');
  await applyAndContinue(page, page.getByRole('button', { name: 'Áp dụng', exact: true }));
  await page.evaluate(() => {
    window.originalAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = () => {
      throw Error('simulated download failure');
    };
  });
  await projectAction(page, 'export');
  await expect(page.locator('#toast')).toContainText('Xuất file thất bại');
  await expect(page.locator('#save-state')).toContainText('Chưa xuất');
  await page.evaluate(() => (HTMLAnchorElement.prototype.click = window.originalAnchorClick));
  const box = await page
    .locator('.graph-card[data-id="card-user-service"] .connector')
    .boundingBox();
  const canvas = await page.locator('#canvas-region').boundingBox();
  await page.mouse.move(box.x + 9, box.y + 9);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 100, canvas.y + 100);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.graph-card')).toHaveCount(4);
  expect((await exportData(page)).relations).toHaveLength(2);
});

test('Mermaid embedded resources and configuration blocked before rendering', async ({
  page,
  baseURL,
}) => {
  const external = [];
  const origin = new URL(baseURL).origin;
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith('blob:')) external.push(r.url());
  });
  await sample(page);
  await selectService(page);
  for (const source of [
    '%%{init: {"themeCSS":"@import url(https://example.com/style.css)"}}%%\nflowchart LR\n A-->B',
    'flowchart LR\n A@{ img: "https://example.com/image.png" }',
  ]) {
    await openEditTab(page);
    await setDocumentHtml(
      page,
      '<pre><code class="language-mermaid">' + source.replace(/>/g, '&gt;') + '</code></pre>',
    );
    await applyAndContinue(page, page.getByRole('button', { name: 'Áp dụng', exact: true }));
    await page.getByRole('button', { name: 'Tổng quan', exact: true }).click();
    const reader = page.frameLocator(READER);
    await expect(reader.locator('p.board-mermaid-status')).toContainText('không được hỗ trợ');
    await expect(reader.locator('figure.board-mermaid')).toHaveCount(0);
  }
  expect(external).toEqual([]);
});

test('English endings example opens, renders and round-trips in both locales', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?examples=all');
  await locale(page, 'en');
  await page.locator('[data-action=english-example]').click();
  await expect(page.locator('.graph-card')).toHaveCount(13);
  await openRow(page, page.locator('.card-row[data-card-id="english-overview"]'));
  await expect(page.frameLocator(READER).locator('body')).toContainText('Lộ trình học');
  await locale(page, 'vi');
  await openRow(page, page.locator('.card-row[data-card-id="english-ed-sounds"]'));
  await expect(page.frameLocator(READER).locator('body')).toContainText('/ɪd/');
  const exported = await exportData(page);
  expect(exported.cards).toHaveLength(13);
  expect(exported.relations).toHaveLength(13);
  await page.locator('#file-input').setInputFiles({
    name: 'lesson.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await page.getByRole('button', { name: 'Áp dụng dữ liệu', exact: true }).click();
  const reexported = await exportData(page);
  // Sidebar selection intentionally focuses the node; viewport is session state.
  expect({ ...reexported, canvas: exported.canvas }).toEqual(exported);
  await openRow(page, page.locator('.card-row[data-card-id="english-s-sounds"]'));
  await expect(page.frameLocator(READER).locator('body')).toContainText('/ɪz/');
  await view(page, 'mind');
  // 12 text nodes plus the Detail components sample, which keeps its paper-note kind.
  await expect(page.locator('.graph-card[data-node-kind=text]')).toHaveCount(12);
  await expect(page.locator('.graph-card')).toHaveCount(13);
  expect(exported.extensions['card-atlas:mind-map'].rootId).toBe('english-overview');
  expect(
    exported.relations.filter((r) => r.extensions['card-atlas:mind-map'].kind === 'branch'),
  ).toHaveLength(12);
  await openRow(page, page.locator('.card-row[data-card-id=english-practice]'));
  await expect(page.frameLocator(READER).locator('ol li')).toHaveCount(12);
  await page.screenshot({ path: 'planning/design/english-endings-example.png' });
  expect(errors).toEqual([]);
});

test('Badges, theme and Fit/Focus preserve project, history and drafts', async ({ page }) => {
  await page.route('**/assets/data/english-endings-example.json', (route) =>
    route.fulfill({ contentType: 'application/json', body: legacyEnglish }),
  );
  await page.goto('/?examples=all');
  await expect(page.locator('[data-action=focus]')).toBeDisabled();
  await page.locator('[data-action=english-example]').click();
  await expect(page.locator('.graph-card[data-id="english-overview"]')).toBeVisible();
  const snapshot = () =>
    page.evaluate(async () => {
      const { store } = await import('/assets/js/app.js');
      return {
        project: store.project,
        undo: store.undoStack.length,
        redo: store.redoStack.length,
        dirty: store.dirty,
      };
    });
  const baseline = await snapshot();
  await expect(page.locator('.graph-card[data-id="english-s-use"] .type-badge')).toHaveText('s-es');
  await expect(page.locator('.graph-card[data-id="english-s-use"] .tag-badge')).toHaveCount(2);
  await expect(page.locator('.graph-card[data-id="english-s-use"] .card-open')).toHaveAttribute(
    'title',
    'Mở Detail · 3 quan hệ',
  );
  await openRow(page, page.locator('.card-row[data-card-id="english-s-use"]'));
  await projectAction(page, 'fit');
  const fitZoom = await page.locator('#zoom-value').textContent();
  await projectAction(page, 'focus');
  expect(await page.locator('#zoom-value').textContent()).not.toEqual(fitZoom);
  const cardBox = await page.locator('.graph-card[data-id="english-s-use"]').boundingBox();
  const frame = await page.locator('#canvas-region').boundingBox();
  expect(Math.abs(cardBox.x + cardBox.width / 2 - frame.x - frame.width / 2)).toBeLessThan(3);
  expect(Math.abs(cardBox.y + cardBox.height / 2 - frame.y - frame.height / 2)).toBeLessThan(3);
  // This legacy fixture has no HTML document, so the unapplied draft is made in the Format tab.
  // The Format tab docks Detail beside the canvas and hides its header/tools: use the toolbar.
  await page.locator('#panel-tabs button').nth(2).click();
  await page.locator('[name=appearance-radius]').fill('24');
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#theme-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[name=appearance-radius]')).toHaveValue('24');
  await expect(page.locator('#detail-locale')).toHaveCount(0);
  // Fit leaves the docked draft, so it asks before closing; Cancel keeps the draft untouched.
  await page.locator('[data-action=fit]').click();
  await expect(page.locator('#modal')).toContainText('Giữ các chỉnh sửa?');
  await page.locator('#modal [data-choice=cancel]').click();
  await expect(page.locator('[name=appearance-radius]')).toHaveValue('24');
  expect(await snapshot()).toEqual(baseline);
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await snapshot()).toEqual(baseline);
  await discardDraft(page);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.graph-card')).toHaveCount(0);
});

test('Focus relation fits both endpoints with the docked relation editor', async ({ page }) => {
  await sample(page);
  await projectAction(page, 'fit');
  const point = await page.evaluate(async () => {
    const { adapter } = await import('/assets/js/app.js');
    return adapter.cy.edges().first().renderedMidpoint();
  });
  const initialFrame = await page.locator('#canvas-region').boundingBox();
  await page.mouse.click(initialFrame.x + point.x, initialFrame.y + point.y);
  await expect(page.locator('input[name=label]')).toBeVisible();
  // The relation editor is docked (no expand button); Focus is the toolbar action.
  await page.locator('[data-action=focus]').click();
  const frame = await page.locator('#canvas-region').boundingBox();
  for (const id of ['card-user-api', 'card-user-service']) {
    const box = await page.locator('.graph-card[data-id="' + id + '"]').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
    expect(box.y).toBeGreaterThanOrEqual(frame.y);
    expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height);
  }
  // Escape dismisses the docked editor together with the relation selection.
  await page.keyboard.press('Escape');
  await expect(page.locator('#detail-panel')).not.toBeVisible();
  await expect(page.locator('[data-action=focus]')).toBeDisabled();
});

test('New Project names blank projects and preserves work when replacement is cancelled', async ({
  page,
}) => {
  await page.goto('/?examples=all');
  await locale(page, 'en');
  await projectAction(page, 'new');
  await expect(page.locator('#new-project-title')).toBeFocused();
  await page.locator('#new-project-title').fill('   ');
  await expect(page.locator('[data-choice=create]')).toBeDisabled();
  await expect(page.locator('#modal-locale')).toHaveCount(0);
  await expect(page.locator('[data-choice=create]')).toBeDisabled();
  await page.locator('#new-project-title').fill('  English Practice  ');
  await page.locator('#new-project-title').press('Enter');
  await expect(page.locator('#project-name')).toHaveText('English Practice');
  await expect(page.locator('#toast')).toHaveText('New project created');
  await locale(page, 'vi');
  await projectAction(page, 'home');
  await page.locator('[data-action=example]').click();
  await page.locator('[data-palette-kind=card]').click();
  await page.keyboard.press('Enter');
  await expect(page.locator('.graph-card')).toHaveCount(5);
  const snapshot = () =>
    page.evaluate(async () => {
      const { store } = await import('/assets/js/app.js');
      return { project: store.project, undo: store.undoStack.length, dirty: store.dirty };
    });
  const before = await snapshot();
  await projectAction(page, 'new');
  await page.locator('#new-project-title').fill('Next Project');
  await page.locator('[data-choice=create]').click();
  await expect(page.locator('#modal')).toContainText('Thay thế dự án hiện tại?');
  await page.locator('[data-choice=cancel]').click();
  expect(await snapshot()).toEqual(before);
  await projectAction(page, 'new');
  await page.locator('#new-project-title').fill('Next Project');
  await page.locator('[data-choice=create]').click();
  await page.locator('[data-choice=replace]').click();
  await expect(page.locator('#project-name')).toHaveText('Next Project');
  await expect(page.locator('.graph-card')).toHaveCount(0);
  await expect(page.locator('[data-action=undo]')).toBeDisabled();
  await expect(page.locator('#zoom-value')).toHaveText('100%');
  expect((await snapshot()).dirty).toEqual(false);
});

test('New Project remains visible and usable at smaller desktop widths', async ({ page }) => {
  await page.goto('/?examples=all');
  for (const width of [1050, 900, 820]) {
    await page.setViewportSize({ width, height: 800 });
    const button = page.locator('.toolbar [data-action=new]');
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    const localeBox = await page.locator('#locale').boundingBox();
    expect(localeBox.x + localeBox.width).toBeLessThanOrEqual(width);
    await button.click();
    await expect(page.locator('#new-project-title')).toBeVisible();
    await page.locator('[data-choice=cancel]').click();
  }
  await page.screenshot({ path: 'planning/design/new-project-desktop.png' });
});

test('embedded image upload is portable in JSON and Detail needs no external request', async ({
  page,
  baseURL,
}) => {
  const external = [],
    errors = [];
  const origin = new URL(baseURL).origin;
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(origin))
      external.push(request.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  const bytes = await fs.readFile('tests/fixtures/english-endings.png');
  await sample(page);
  await locale(page, 'en');
  await selectService(page);
  await openEditTab(page);
  await page
    .locator(IMAGE_INPUT)
    .setInputFiles({ name: 'english-endings.png', mimeType: 'image/png', buffer: bytes });
  await expect(page.frameLocator(EDITOR_FRAME).locator('figure img')).toBeVisible();
  const beforeApply = await page.evaluate(async () => {
    const { store } = await import('/assets/js/app.js');
    return store.project.cards.find((c) => c.id === 'card-user-service').extensions?.[
      'card-atlas:images'
    ];
  });
  expect(beforeApply).toBeUndefined();
  await theme(page);
  await applyAndContinue(page, page.getByRole('button', { name: 'Apply', exact: true }));
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await expect
    .poll(() =>
      page
        .frameLocator(READER)
        .locator('img')
        .evaluate((image) => image.naturalWidth),
    )
    .toBe(640);
  const exported = await exportData(page);
  const card = exported.cards.find((c) => c.id === 'card-user-service');
  const attachments = card.extensions['card-atlas:images'];
  expect(Object.values(attachments)[0]).toEqual({
    name: 'english-endings.png',
    mimeType: 'image/png',
    data: bytes.toString('base64'),
  });
  expect(card.extensions['example:source']).toBeTruthy();
  await page.reload();
  await page.locator('#file-input').setInputFiles({
    name: 'with-image.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await page.locator('[data-choice=apply]').click();
  await selectService(page);
  await expect
    .poll(() =>
      page
        .frameLocator(READER)
        .locator('img')
        .evaluate((image) => image.naturalWidth),
    )
    .toBe(640);
  expect(await exportData(page)).toEqual(exported);
  await theme(page);
  await page.screenshot({ path: 'planning/design/embedded-image-detail.png' });
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('embedded image drafts cancel, removal undoes and SVG upload is rejected', async ({
  page,
}) => {
  const png = await fs.readFile('tests/fixtures/english-endings.png');
  await sample(page);
  await selectService(page);
  await openEditTab(page);
  const editorImages = page.frameLocator(EDITOR_FRAME).locator('img');
  const readerImages = page.frameLocator(READER).locator('img');
  await expect(editorImages).toHaveCount(0);
  await page.locator(IMAGE_INPUT).setInputFiles({
    name: 'bad.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
  });
  await expect(page.locator('.block-editor-notice')).toContainText('Ảnh không hợp lệ');
  await expect(editorImages).toHaveCount(0);
  await page
    .locator(IMAGE_INPUT)
    .setInputFiles({ name: 'chart.png', mimeType: 'image/png', buffer: png });
  await expect(editorImages).toHaveCount(1);
  await discardDraft(page);
  await expect(editorImages).toHaveCount(0);
  await setDocumentHtml(page, '<h1>Chart</h1>');
  await page
    .locator(IMAGE_INPUT)
    .setInputFiles({ name: 'chart.png', mimeType: 'image/png', buffer: png });
  await expect(editorImages).toHaveCount(1);
  await applyAndContinue(page, page.getByRole('button', { name: 'Áp dụng', exact: true }));
  await page.getByRole('button', { name: 'Tổng quan', exact: true }).click();
  await expect(readerImages).toBeVisible();
  await projectAction(page, 'undo');
  await expect(readerImages).toHaveCount(0);
  await projectAction(page, 'redo');
  await expect(readerImages).toBeVisible();
  await openEditTab(page);
  await editorImages.click();
  await page.keyboard.press('Delete');
  await expect(editorImages).toHaveCount(0);
  await applyAndContinue(page, page.getByRole('button', { name: 'Áp dụng', exact: true }));
  await page.getByRole('button', { name: 'Tổng quan', exact: true }).click();
  await expect(readerImages).toHaveCount(0);
  await projectAction(page, 'undo');
  await expect(readerImages).toBeVisible();
});

test('Card action opens overview without movement and click image fits naturally', async ({
  page,
}) => {
  await page.goto('/?examples=all');
  await page.locator('[data-action=english-example]').click();
  const snapshot = () =>
    page.evaluate(async () => {
      const { store } = await import('/assets/js/app.js');
      return { project: store.project, undo: store.undoStack.length, dirty: store.dirty };
    });
  const before = await snapshot();
  const open = page.locator('.graph-card[data-id="english-overview-detail-components"] .card-open');
  await open.click();
  await expect(page.locator('#panel-title')).toHaveText('Thành phần Detail');
  await expect(page.getByRole('button', { name: 'Tổng quan', exact: true })).toHaveClass(/active/);
  const reader = page.frameLocator(READER);
  await expect(reader.locator('figure.board-mermaid svg')).toBeVisible();
  const image = reader.locator('img').first();
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((i) => i.naturalWidth)).toBe(240);
  await image.hover();
  await expect(page.locator('.image-preview')).toHaveCount(0);
  await image.click();
  const preview = page.locator('.image-preview');
  await expect(preview).toBeVisible();
  await expect(page.locator('.image-preview-image')).toHaveCSS('width', '240px');
  await expect(page.locator('.image-preview-image')).toHaveCSS('height', '163px');
  await expect(preview).toContainText('100%');
  const box = await preview.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(1440);
  await page.screenshot({ path: 'planning/design/card-image-hover-light.png' });
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await theme(page);
  await expect(reader.locator('figure.board-mermaid svg')).toBeVisible();
  await image.scrollIntoViewIfNeeded();
  await image.click();
  await expect(preview).toBeVisible();
  await page.screenshot({ path: 'planning/design/card-image-hover-dark.png' });
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  expect(await snapshot()).toEqual(before);
  await locale(page, 'en');
  await expect(
    page.locator('.graph-card[data-id="english-overview-detail-components"] .card-open'),
  ).toHaveAttribute('aria-label', 'Open Detail: Thành phần Detail');
});

test('Oversized click image defaults Fit and explicit 100 percent scrolls', async ({ page }) => {
  await page.goto('/?examples=all');
  const imageData = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1800;
    c.height = 1200;
    c.getContext('2d').fillRect(0, 0, 1800, 1200);
    return c.toDataURL('image/png').split(',')[1];
  });
  const project = JSON.parse(example);
  project.cards[0].title =
    'Understanding the complete authentication workflow across several services';
  project.cards[0].summary =
    'This card describes authentication, authorization and the responsibility of each service in a distributed project.';
  project.cards[0].content = 'Large';
  project.cards[0].extensions = {
    'card-atlas:images': {
      'image-large': { name: 'large.png', mimeType: 'image/png', data: imageData },
    },
    'card-atlas:document': {
      version: 1,
      format: 'html-bs5',
      components: [
        { tag: 'img', attributes: { src: 'attachment:image-large', alt: 'Large' }, children: [] },
      ],
    },
  };
  await page.locator('#file-input').setInputFiles({
    name: 'large.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page.locator('[data-choice=apply]').click();
  await openRow(page, page.locator('.card-row[data-card-id="card-user-api"]'));
  await expect(page.locator('.graph-card[data-id="card-user-api"] h3')).toHaveCSS(
    '-webkit-line-clamp',
    '2',
  );
  const image = page.frameLocator(READER).locator('img');
  await expect.poll(() => image.evaluate((i) => i.naturalWidth)).toBe(1800);
  await image.click();
  const fitBox = await page.locator('.image-preview-image').boundingBox();
  expect(fitBox.width).toBeLessThanOrEqual(1080);
  expect(fitBox.height).toBeLessThanOrEqual(675);
  await page.locator('.image-preview-header button').nth(1).click();
  await expect(page.locator('.image-preview-image')).toHaveCSS('width', '1800px');
  await expect(page.locator('.image-preview-image')).toHaveCSS('height', '1200px');
  const dimensions = await page.locator('.image-preview-frame').evaluate((e) => ({
    width: e.clientWidth,
    height: e.clientHeight,
    scrollWidth: e.scrollWidth,
    scrollHeight: e.scrollHeight,
  }));
  expect(dimensions.scrollWidth).toBeGreaterThan(dimensions.width);
  expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.height);
  await page.locator('.image-preview-frame').evaluate((e) => {
    e.scrollLeft = 300;
    e.scrollTop = 200;
  });
  await expect(page.locator('.image-preview')).toBeVisible();
  await page.keyboard.press('Escape');
  await openRow(page, page.locator('.card-row[data-card-id="card-user-service"]'));
  await expect(page.locator('.image-preview')).toHaveCount(0);
});

test('Writing workspace inherits global locale, preserves scroll across theme and previews safely', async ({
  page,
}) => {
  await sample(page);
  await locale(page, 'en');
  await selectService(page);
  await openEditTab(page);
  await page.locator('[data-editor-mode=html]').click();
  const input = page.locator('[data-editor-source]');
  const text =
    '<h1>Draft document</h1><h2>First section</h2><p>UniqueInsideBodyOnly</p><h2>Second section</h2>' +
    '<p>Long paragraph.</p>'.repeat(100);
  await input.fill(text);
  // The source editor grows with its text, so the panel body is the scroll container.
  const body = page.locator('#panel-body');
  await body.evaluate((e) => (e.scrollTop = 250));
  const before = await page.evaluate(async () => {
    const { store } = await import('/assets/js/app.js');
    return { project: store.project, undo: store.undoStack.length };
  });
  await theme(page);
  expect(await body.evaluate((e) => e.scrollTop)).toBe(250);
  await expect(page.locator('#html-writing-toggle')).toHaveAttribute(
    'aria-label',
    'Focused writing',
  );
  await page.locator('#html-writing-toggle').click();
  await expect(page.locator('html')).toHaveClass(/writing-mode/);
  expect((await input.boundingBox()).width).toBeGreaterThan(700);
  await page.locator('[data-editor-mode=visual]').click();
  await expect(page.frameLocator(EDITOR_FRAME).locator('p').first()).toHaveText(
    'UniqueInsideBodyOnly',
  );
  expect(
    await page.evaluate(async () => {
      const { store } = await import('/assets/js/app.js');
      return { project: store.project, undo: store.undoStack.length };
    }),
  ).toEqual(before);
  await page.screenshot({ path: 'planning/design/writing-preview-dark.png' });
  await page.locator('[data-editor-mode=html]').click();
  await expect(input).toHaveText(text);
  await page.locator('#writing-exit').click();
  await expect(page.locator('html')).not.toHaveClass(/writing-mode/);
  await applyAndContinue(page, page.locator('#panel-body [type=submit]'));
  await page.locator('[data-action=close]').click();
  await openSearch(page);
  await page.locator('#search').fill('UniqueInsideBodyOnly');
  await expect(page.locator('.card-row')).toHaveCount(1);
  await expect(page.locator('.search-excerpt mark')).toHaveText('UniqueInsideBodyOnly');
});

test('Local recovery is opt-in, restores draft after reload and deletes data when disabled', async ({
  page,
}) => {
  const recoveredSource = () =>
    page.evaluate(async () => {
      const { readRecovery } = await import('/assets/js/store/recovery.js');
      return (await readRecovery())?.editorSource?.source;
    });
  const draft = '<p>Unapplied recovery draft</p>';
  await sample(page);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await selectService(page);
  await openEditTab(page);
  await page.locator('[data-editor-mode=html]').click();
  await page.locator('[data-editor-source]').fill(draft);
  await projectAction(page, 'recovery');
  await page.locator('[data-choice=enable]').click();
  await expect(page.locator('#recovery-status')).toContainText('khôi phục');
  await expect.poll(recoveredSource).toBe(draft);
  page.on('dialog', (dialog) => dialog.accept());
  await page.reload();
  await expect(page.locator('[data-choice=restore]')).toBeVisible();
  await page.locator('[data-choice=restore]').click();
  await expect(page.locator('[data-editor-source]')).toHaveText(draft);
  await expect(page.locator('.graph-card')).toHaveCount(4);
  await discardDraft(page);
  await expect.poll(recoveredSource).not.toBe(draft);
  await projectAction(page, 'recovery');
  await page.locator('[data-choice=disable]').click();
  await expect.poll(() => page.evaluate(() => localStorage.length)).toBe(0);
  expect(
    await page.evaluate(async () =>
      (await window.indexedDB.databases()).some((db) => db.name === 'card-atlas-recovery'),
    ),
  ).toBe(false);
});

test('Recovery failure is visible and export remains available', async ({ page }) => {
  await sample(page);
  await page.evaluate(() => {
    window.indexedDB.open = () => {
      throw new Error('quota');
    };
  });
  await projectAction(page, 'recovery');
  await page.locator('[data-choice=enable]').click();
  await expect(page.locator('#recovery-status')).toContainText('Không lưu');
  const data = await exportData(page);
  expect(data.cards).toHaveLength(4);
});

test('Format previews appearance in the draft and applies one undo with portable JSON', async ({
  page,
}) => {
  await sample(page);
  await selectService(page);
  // The Format tab docks Detail beside the canvas and hides its header/tools: use the toolbar.
  await page.locator('#panel-tabs button').nth(2).click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await page.locator('[name=width]').fill('360');
  await page.locator('[name=height]').fill('230');
  await page.locator('[name=appearance-radius]').fill('24');
  await page.locator('[name=appearance-borderWidth]').fill('3');
  await page.locator('[name=appearance-align]').selectOption('center');
  await expect(page.locator('#format-card-preview .graph-card')).toHaveCSS('border-radius', '24px');
  await expect(page.locator('#format-card-preview h3')).toHaveText('User Service');
  await expect(page.locator('#cards-layer .graph-card[data-id="card-user-service"]')).toHaveCSS(
    'width',
    '260px',
  );
  await page.screenshot({ path: 'planning/design/detail-format-light.png' });
  await applyAndContinue(page, page.locator('.editor [type=submit]'));
  const card = page.locator('#cards-layer .graph-card[data-id="card-user-service"]');
  await expect(card).toHaveCSS('width', '360px');
  await expect(card).toHaveCSS('border-radius', '24px');
  await page.locator('[data-action=undo]').first().click();
  await expect(card).toHaveCSS('width', '260px');
  await expect(card.locator('h3')).toHaveText('User Service');
  await page.locator('[data-action=redo]').first().click();
  await expect(card).toHaveCSS('width', '360px');
  const data = await exportData(page);
  expect(
    data.cards.find((c) => c.id === 'card-user-service').extensions['card-atlas:appearance'].radius,
  ).toBe(24);
  // Undo/Redo close the docked Format panel; reopen it from the card.
  await card.locator('.card-open').click();
  await page.locator('#panel-tabs button').nth(2).click();
  await page.locator('[name=appearance-radius]').fill('40');
  await discardDraft(page);
  await expect(page.locator('[name=appearance-radius]')).toHaveValue('24');
  await page.locator('#locale').selectOption('en');
  await page.locator('#theme-toggle').click();
  await page.screenshot({ path: 'planning/design/detail-format-dark.png' });
  await expect(page.locator('#panel-tabs button').nth(2)).toHaveText('Format');
});

test('Text toolbar formats selection and colored text remains safe in preview and reader', async ({
  page,
}) => {
  await sample(page);
  await selectService(page);
  await openEditTab(page);
  // A style outside the allowed list is refused by the editor: it stays in source mode.
  await page.locator('[data-editor-mode=html]').click();
  await page
    .locator('[data-editor-source]')
    .fill('<p><span style="color:red;position:fixed">Bad</span></p>');
  await page.locator('[data-editor-mode=visual]').click();
  await expect(page.locator('[data-editor-mode=html]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(SUBMIT)).toBeDisabled();
  await setDocumentHtml(
    page,
    '<p><span style="color:#d34f45">Important</span></p>' +
      '<p>&lt;img src=x onerror=alert(1)&gt;</p><p>Plain</p>',
  );
  const editor = page.frameLocator(EDITOR_FRAME);
  await expect(editor.locator('span').first()).toHaveCSS('color', 'rgb(211, 79, 69)');
  const plain = editor.locator('p', { hasText: /^Plain$/ });
  await plain.dblclick();
  await page.keyboard.press('Control+a');
  await page.locator('.gjs-rte-toolbar [data-locale-key=blockBold]').click();
  await expect(plain.locator('b, strong')).toHaveText('Plain');
  await applyAndContinue(page, page.locator('#panel-body [type=submit]'));
  await page.locator('#panel-tabs button').nth(0).click();
  const reader = page.frameLocator(READER);
  await expect(reader.locator('span').first()).toHaveCSS('color', 'rgb(211, 79, 69)');
  await expect(reader.locator('b, strong')).toHaveText('Plain');
  await expect(reader.locator('img')).toHaveCount(0);
  await expect(reader.locator('body')).toContainText('<img src=x onerror=alert(1)>');
});
