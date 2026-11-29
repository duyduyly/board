import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import { openSearch, projectAction, theme, view } from './ui-driver.mjs';
import { DOCUMENT, documentText } from '../assets/js/graph/html-document.js';
const gif = {
  name: 'cover.gif',
  mimeType: 'image/gif',
  data: 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
};
const imageNS = 'card-atlas:images',
  nodeNS = 'card-atlas:node',
  viewsNS = 'card-atlas:views';
const CARD = 'card-user-service';
const readProject = (page) =>
  page.evaluate(async () => (await import('/assets/js/app.js')).store.project);
async function start(page, fixture = null) {
  await page.goto('/?examples=all');
  if (fixture) {
    await page.locator('#file-input').setInputFiles({
      name: 'fixture.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(fixture)),
    });
    await page.locator('[data-choice=apply]').click();
  } else await page.locator('[data-template=architecture]').click();
  await expect(page.locator('.graph-card')).toHaveCount(4);
  await openSearch(page);
  await page.locator('.card-row[data-card-id=' + CARD + ']').click();
}
const editorFrame = (page) => page.frameLocator('#block-editor .gjs-frame');
// The Detail Edit tab is the block editor: a draft is a typed change to the first paragraph.
async function typeDraft(page, text) {
  await page.locator('#panel-tabs button').nth(1).click();
  await editorFrame(page).locator('p').first().dblclick();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(text);
  await expect(editorFrame(page).locator('body')).toContainText(text);
}
async function tools(page) {
  if (!(await page.locator('.node-transfer-tools').evaluate((e) => e.open)))
    await page.locator('.node-transfer-tools summary').click();
}
async function upload(page, value) {
  await tools(page);
  await page.locator('#import-node-file').setInputFiles({
    name: 'node.json',
    mimeType: 'application/json',
    buffer: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)),
  });
  await expect(page.locator('#modal')).toBeVisible();
}
async function exportFile(page, draft = false) {
  await tools(page);
  await page.locator('#export-node').click();
  if (draft) await page.locator('#transfer-source').selectOption('draft');
  if (await page.locator('#transfer-acknowledge').count())
    await page.locator('#transfer-acknowledge').check();
  const pending = page.waitForEvent('download');
  await page.locator('[data-choice=accept]').click();
  const download = await pending;
  return JSON.parse(await fs.readFile(await download.path(), 'utf8'));
}
const htmlDocument = (...components) => ({ version: 1, format: 'html-bs5', components });
const element = (tag, children = [], attributes = {}) => ({ tag, attributes, children });
function setDocument(card, doc) {
  card.extensions[DOCUMENT] = doc;
  card.content = documentText(doc);
}
async function imageFixture() {
  const fixture = JSON.parse(await fs.readFile('assets/data/example.json', 'utf8'));
  const card = fixture.cards.find((c) => c.id === CARD);
  card.extensions = {
    'test:extra': { old: true },
    [nodeNS]: { kind: 'image-text', coverImageId: 'cover' },
    [imageNS]: {
      cover: gif,
      body: {
        name: 'body.png',
        mimeType: 'image/png',
        data: (await fs.readFile('tests/fixtures/english-endings.png')).toString('base64'),
      },
      unused: { ...gif, name: 'unused.gif' },
    },
  };
  setDocument(
    card,
    htmlDocument(
      element('h1', ['User Service']),
      element('p', ['Original paragraph.']),
      element('img', [], { src: 'attachment:body', alt: 'Used' }),
    ),
  );
  return fixture;
}
function incoming(card) {
  const source = structuredClone(card);
  source.id = 'foreign';
  source.title = 'Imported node';
  source.summary = 'Imported summary';
  source.position = { x: 9000, y: 9000 };
  source.size = { width: 420, height: 260 };
  source.style = { backgroundColor: '#123456', textColor: '#FFFFFF', borderColor: '#456789' };
  source.extensions[imageNS].cover = { ...gif, name: 'incoming.gif' };
  source.extensions['card-atlas:appearance'] = { radius: 35 };
  source.extensions['test:extra'] = { new: true };
  source.extensions['test:new'] = { enabled: true };
  setDocument(
    source,
    htmlDocument(
      element('h1', ['Imported']),
      element('p', ['Imported paragraph.']),
      element('img', [], { src: 'attachment:cover', alt: 'New cover' }),
    ),
  );
  return {
    version: '1.0',
    cards: [source],
    relations: [],
    extensions: { [viewsNS]: { mindMap: { sizes: { foreign: { width: 350, height: 230 } } } } },
  };
}
// Apply closes the Detail panel; the model is read afterwards.
async function applyDraft(page) {
  await page.locator('#panel-body [type=submit]').click();
  await expect(page.locator('#detail-panel')).not.toBeVisible();
}
test('Node export applied/draft, project exclusion consent and unused image option', async ({
  page,
}) => {
  const fixture = await imageFixture();
  fixture.extensions = { 'test:project': { foreignRef: 'card-user-api' } };
  await start(page, fixture);
  await typeDraft(page, 'Unapplied paragraph');
  const before = await readProject(page);
  await tools(page);
  await page.locator('#export-node').click();
  await expect(page.locator('[data-choice=accept]')).toBeDisabled();
  await page.screenshot({ path: 'planning/design/feedback-02-node-export.png' });
  await page.locator('[data-choice=cancel]').click();
  const applied = await exportFile(page),
    draft = await exportFile(page, true);
  expect(applied.cards[0].title).toBe('User Service');
  expect(applied.cards[0].content).toContain('Original paragraph.');
  expect(applied.cards[0].content).not.toContain('Unapplied paragraph');
  expect(draft.cards[0].content).toContain('Unapplied paragraph');
  expect(applied.cards).toHaveLength(1);
  expect(applied.relations).toEqual([]);
  expect(applied.extensions?.['test:project']).toBeUndefined();
  expect(applied.cards[0].extensions['test:extra']).toEqual({ old: true });
  expect(Object.keys(applied.cards[0].extensions[imageNS])).toHaveLength(3);
  await tools(page);
  await page.locator('#export-node').click();
  await page.locator('#transfer-acknowledge').check();
  await page.locator('#transfer-unused').uncheck();
  const wait = page.waitForEvent('download');
  await page.locator('[data-choice=accept]').click();
  const pruned = JSON.parse(await fs.readFile(await (await wait).path(), 'utf8'));
  expect(Object.keys(pruned.cards[0].extensions[imageNS])).toEqual(['cover', 'body']);
  expect(await readProject(page)).toEqual(before);
  await expect(editorFrame(page).locator('body')).toContainText('Unapplied paragraph');
});
test('Node Update remaps image collision and preserves cover/geometry/relations with one Apply undo', async ({
  page,
}) => {
  const fixture = await imageFixture();
  await start(page, fixture);
  const before = await readProject(page),
    current = before.cards.find((c) => c.id === CARD),
    source = incoming(current);
  await upload(page, source);
  await expect(page.locator('.transfer-result')).toContainText('cover-import-1');
  await page.screenshot({ path: 'planning/design/feedback-02-node-preview.png' });
  await expect(page.locator('#modal-locale')).toHaveCount(0);
  await page.locator('[data-choice=accept]').click();
  expect(await readProject(page)).toEqual(before);
  await expect(editorFrame(page).locator('body')).toContainText('Imported paragraph.');
  await applyDraft(page);
  const after = await readProject(page),
    updated = after.cards.find((c) => c.id === current.id);
  expect(updated.title).toBe('Imported node');
  expect(updated.position).toEqual(current.position);
  expect(updated.size).toEqual(current.size);
  expect(updated.style).toEqual(current.style);
  expect(after.relations).toEqual(before.relations);
  expect(updated.extensions[nodeNS].coverImageId).toBe('cover');
  expect(updated.extensions[imageNS].cover.name).toBe('cover.gif');
  expect(JSON.stringify(updated.extensions[DOCUMENT])).toContain('attachment:cover-import-1');
  expect(updated.extensions['test:extra']).toEqual({ old: true });
  expect(updated.extensions['test:new']).toEqual({ enabled: true });
  await projectAction(page, 'undo');
  expect(await readProject(page)).toEqual(before);
  await projectAction(page, 'redo');
  expect(await readProject(page)).toEqual(after);
});
test('Node format opt-in affects only active view and explicitly replaces conflicting extensions', async ({
  page,
}) => {
  await start(page, await imageFixture());
  await view(page, 'mind');
  // Converting to Mind Map closes Detail; reopen the note from the search drawer.
  if (!(await page.locator('#detail-panel').isVisible())) {
    await openSearch(page);
    await page.locator('.card-row[data-card-id=' + CARD + ']').click();
  }
  const before = await readProject(page),
    current = before.cards.find((c) => c.id === CARD);
  await theme(page);
  await upload(page, incoming(current));
  await page.locator('#transfer-format').check();
  await page.locator('#transfer-unknown').check();
  await page.screenshot({ path: 'planning/design/feedback-02-node-preview-dark.png' });
  await page.locator('[data-choice=accept]').click();
  await applyDraft(page);
  const after = await readProject(page),
    card = after.cards.find((c) => c.id === current.id);
  expect(card.size).toEqual(current.size);
  expect(card.position).toEqual(current.position);
  expect(after.extensions[viewsNS].mindMap.sizes[current.id]).toEqual({ width: 350, height: 230 });
  expect(card.extensions[nodeNS].coverImageId).toBe('cover-import-1');
  expect(card.extensions['card-atlas:appearance'].radius).toBe(35);
  expect(card.extensions['test:extra']).toEqual({ new: true });
  await projectAction(page, 'undo');
  expect(await readProject(page)).toEqual(before);
});
test('Node Add preview then draft guard Cancel/Discard, independent ID and atomic undo', async ({
  page,
}) => {
  await start(page, await imageFixture());
  const before = await readProject(page),
    source = incoming(before.cards[1]);
  await typeDraft(page, 'Keep dirty draft');
  await upload(page, source);
  await page.locator('#transfer-node-mode').selectOption('add');
  await expect(page.locator('#transfer-format')).toBeDisabled();
  await page.locator('[data-choice=accept]').click();
  await page.locator('[data-choice=cancel]').click();
  expect(await readProject(page)).toEqual(before);
  await expect(editorFrame(page).locator('body')).toContainText('Keep dirty draft');
  await upload(page, source);
  await page.locator('#transfer-node-mode').selectOption('add');
  await page.locator('[data-choice=accept]').click();
  await page.locator('[data-choice=discard]').click();
  const after = await readProject(page);
  expect(after.cards).toHaveLength(5);
  expect(after.relations).toEqual(before.relations);
  const added = after.cards.at(-1);
  expect(added.id).not.toBe('foreign');
  expect(added.position).not.toEqual(source.cards[0].position);
  expect(added.title).toBe('Imported node');
  await projectAction(page, 'undo');
  expect(await readProject(page)).toEqual(before);
  await projectAction(page, 'redo');
  expect(await readProject(page)).toEqual(after);
});
test('Node invalid/dangling files preserve draft and project, unknown project import requires consent', async ({
  page,
}) => {
  await start(page, await imageFixture());
  await typeDraft(page, 'Keep');
  const before = await readProject(page),
    source = incoming(before.cards[1]);
  const withImage = (src) => {
    const copy = structuredClone(source);
    setDocument(copy.cards[0], htmlDocument(element('img', [], { src, alt: 'Image' })));
    return copy;
  };
  const dangling = withImage('attachment:not-there');
  const malformed = withImage('attachment:cover.bad');
  for (const invalid of ['{', before, dangling, malformed]) {
    await upload(page, invalid);
    await expect(page.locator('#modal h2')).toContainText('Không thể');
    await page.locator('[data-choice=cancel]').click();
    await expect(editorFrame(page).locator('body')).toContainText('Keep');
    expect(await readProject(page)).toEqual(before);
  }
  source.extensions['test:project'] = { secret: 'do not merge' };
  await upload(page, source);
  await expect(page.locator('[data-choice=accept]')).toBeDisabled();
  await page.locator('#transfer-acknowledge').check();
  await expect(page.locator('[data-choice=accept]')).toBeEnabled();
  await page.locator('[data-choice=cancel]').click();
  await expect(editorFrame(page).locator('body')).toContainText('Keep');
  expect(await readProject(page)).toEqual(before);
});

test('Async file read refuses stale drafts and Format Guide downloads standalone example', async ({
  page,
}) => {
  await start(page, await imageFixture());
  await page.locator('#panel-tabs button').nth(1).click();
  const before = await readProject(page);
  await tools(page);
  await page.evaluate(() => {
    const original = window.File.prototype.arrayBuffer;
    window.File.prototype.arrayBuffer = async function () {
      await new Promise((resolve) => {
        window.releaseTransferRead = resolve;
      });
      return original.call(this);
    };
  });
  await page.locator('#import-node-file').setInputFiles({
    name: 'delayed.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(incoming(before.cards[1]))),
  });
  await expect.poll(() => page.evaluate(() => typeof window.releaseTransferRead)).toBe('function');
  await typeDraft(page, 'Newer draft');
  await page.evaluate(() => window.releaseTransferRead());
  await expect(page.locator('#modal')).toContainText('đã thay đổi');
  await page.locator('[data-choice=cancel]').click();
  await expect(editorFrame(page).locator('body')).toContainText('Newer draft');
  expect(await readProject(page)).toEqual(before);
  await projectAction(page, 'format');
  await expect(page.locator('#modal')).toContainText('Trao đổi offline');
  const pending = page.waitForEvent('download');
  await page.locator('#node-example-download').click();
  const example = JSON.parse(await fs.readFile(await (await pending).path(), 'utf8'));
  expect(example.cards).toHaveLength(1);
  expect(example.relations).toEqual([]);
  await page.locator('[data-choice=cancel]').click();
  await expect(editorFrame(page).locator('body')).toContainText('Newer draft');
});
