import { discardDraft } from './ui-driver.mjs';
import { view as switchMapView } from './ui-driver.mjs';
import { applyAndContinue } from './ui-driver.mjs';
import { projectAction, locale, theme, view, openRow } from './ui-driver.mjs';
import { test, expect } from '@playwright/test';
test('renderer prototype single curved edge and text bounds', async ({ page }) => {
  await page.goto('/?examples=all');
  await projectAction(page, 'new');
  await page.locator('[data-choice=create]').click();
  await page.evaluate(async () => {
    const { store, adapter } = await import('/assets/js/app.js');
    const { newCard, newRelation } = await import('/assets/js/store/project-store.js');
    const { blank } = await import('/assets/js/json/validator.js');
    const p = blank();
    p.cards = [newCard({ x: 30, y: 30 }, 'Root'), newCard({ x: 380, y: 130 }, 'Topic')];
    p.relations = [newRelation(p.cards[0].id, p.cards[1].id)];
    store.replace(p);
    store.switchView('mind');
    adapter.sync(store.project, null, 'mind');
    adapter.fit();
  });
  await expect(page.locator('.simple-node')).toHaveCount(2);
  const curve = await page.evaluate(async () => {
    const { adapter } = await import('/assets/js/app.js');
    const e = adapter.cy.edges()[0];
    return {
      style: e.style('curve-style'),
      points: e.controlPoints(),
      width: adapter.cy.nodes()[0].width(),
    };
  });
  expect(curve.style).toBe('unbundled-bezier');
  expect(curve.points.length).toBeGreaterThan(0);
  expect(curve.width).toBe(260);
  await page.screenshot({ path: 'planning/design/mind-map-prototype.png' });
});

async function sample(page) {
  await page.goto('/?examples=all');
  await page.locator('[data-action=mind-example]').click();
  await expect(page.locator('#card-list .card-row')).toHaveCount(13);
  await locale(page, 'en');
}
async function data(page) {
  return page.evaluate(async () => {
    const { store } = await import('/assets/js/app.js');
    return {
      project: store.project,
      dirty: store.dirty,
      history: store.undoStack.length,
      view: store.activeView,
      viewports: store.viewports,
    };
  });
}
async function format(page, id = 'illustration') {
  await openRow(page, page.locator('.card-row[data-card-id="' + id + '"]'));
  await page.getByRole('button', { name: 'Format', exact: true }).click();
}
test('mixed nodes, image decode, Detail click and curves in both themes', async ({ page }) => {
  const errors = [],
    external = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:4173') && !r.url().startsWith('data:'))
      external.push(r.url());
  });
  await sample(page);
  await expect(page.locator('.graph-card[data-id=illustration] img')).toHaveAttribute(
    'src',
    new RegExp('^data:image/png;base64,'),
  );
  await view(page, 'mind');
  await expect(page.locator('.simple-node')).toHaveCount(13);
  await expect(page.locator('.root-node')).toHaveCount(1);
  await expect(page.locator('.detached-node')).toHaveCount(1);
  await openRow(page, page.locator('.card-row[data-card-id=illustration]'));
  await projectAction(page, 'focus');
  const img = page.locator('.graph-card[data-id=illustration] img');
  await expect.poll(() => img.evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);
  await page.locator('[data-action=close]').click();
  await img.dblclick();
  await expect(page.locator('#detail-panel')).toBeVisible();
  await expect(page.locator('#panel-title')).toHaveText('Minh họa đuôi từ');
  await theme(page);
  await page.screenshot({ path: 'planning/design/mind-map-dark.png' });
  await theme(page);
  await page.screenshot({ path: 'planning/design/mind-map-light.png' });
  await locale(page, 'vi');
  await expect(page.locator('#map-view')).toHaveAttribute('aria-label', 'Kiểu bản đồ');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
test('switch preserves draft, geometry resize isolation and atomic undo', async ({ page }) => {
  await sample(page);
  const before = await data(page);
  expect(before.view).toBe('mind');
  await format(page, 'english-overview');
  await page.locator('input[name=width]').fill('340');
  // CA-UX-01: a dirty draft is guarded on view switch; Cancel keeps both view and draft.
  await page.locator('[data-map-view=card]').click();
  await expect(page.locator('#modal')).toBeVisible();
  await page.locator('[data-choice=cancel]').click();
  await expect(page.locator('[data-map-view=mind]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('input[name=width]')).toHaveValue('340');
  expect((await data(page)).history).toBe(before.history);
  // Apply from the guard commits the Mind Map size; the guard consumes that click, so switch again.
  await page.locator('[data-map-view=card]').click();
  await page.locator('[data-choice=apply]').click();
  await page.locator('[data-map-view=card]').click();
  await expect(page.locator('[data-map-view=card]')).toHaveAttribute('aria-pressed', 'true');
  // The card is still selected, so reopen Detail from the card like a keyboard user.
  await page.locator('.graph-card[data-id=english-overview]').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Format', exact: true }).click();
  await expect(page.locator('input[name=width]')).not.toHaveValue('340');
  await page.locator('input[name=width]').fill('300');
  await applyAndContinue(page, page.locator('.editor button[type=submit]'));
  const after = await data(page);
  expect(after.project.cards[0].size.width).toBe(300);
  expect(after.project.extensions['card-atlas:views'].mindMap.sizes['english-overview'].width).toBe(
    340,
  );
  expect(after.history).toBe(before.history + 2);
  // The docked inspector hides the Detail tools, so undo from the toolbar.
  await page.locator('[data-action=undo]').click();
  await page.locator('[data-action=undo]').click();
  expect((await data(page)).project).toEqual(before.project);
});
test('view switch alone leaves model and history unchanged; export retains both viewport sets', async ({
  page,
}) => {
  await sample(page);
  const before = await data(page);
  await view(page, 'mind');
  await page.locator('[data-action=zoom-in]').click();
  await view(page, 'card');
  const after = await data(page);
  expect(after.project).toEqual(before.project);
  expect(after.history).toBe(before.history);
  expect(after.dirty).toBe(before.dirty);
  const output = await page.evaluate(async () => {
    const { store } = await import('/assets/js/app.js');
    const { serialize, stage } = await import('/assets/js/json/validator.js');
    const text = serialize(store.project, store.viewport, store.viewports);
    return { project: JSON.parse(text), errors: stage(text).errors };
  });
  expect(output.errors).toEqual([]);
  expect(output.project.extensions['card-atlas:views'].mindMap.viewport).toBeTruthy();
});
// The attachment-removal control and its cover-delete guard left the Edit tab when images moved into
// the block editor (d828231), so only the cover picker style flow remains testable here.
test('cover picker style Apply and Cancel', async ({ page }) => {
  await sample(page);
  await format(page);
  await page.locator('select[name=node-kind]').selectOption('image-text');
  await page.locator('select[name=node-imageFit]').selectOption('cover');
  await discardDraft(page);
  await expect(page.locator('select[name=node-kind]')).toHaveValue('image');
  await page.locator('select[name=node-kind]').selectOption('image-text');
  await applyAndContinue(page, page.locator('.editor button[type=submit]'));
  expect(
    (await data(page)).project.cards.find((c) => c.id === 'illustration').extensions[
      'card-atlas:node'
    ].kind,
  ).toBe('image-text');
  await expect(page.locator('select[name=node-coverImageId]')).toHaveValue('cover');
  await page.locator('select[name=node-kind]').selectOption('text');
  await page.locator('select[name=node-coverImageId]').selectOption('');
  await applyAndContinue(page, page.locator('.editor button[type=submit]'));
  const node = (await data(page)).project.cards.find((c) => c.id === 'illustration').extensions[
    'card-atlas:node'
  ];
  expect(node.kind).toBe('text');
  expect(node.coverImageId).toBeUndefined();
});
test('Root detach explicit atomic, relation invariants and delete undo', async ({ page }) => {
  await sample(page);
  await switchMapView(page, 'mind');
  await format(page, 'english-s-use');
  const before = await data(page);
  await page.locator('#set-root').click();
  await expect(page.locator('#modal')).toBeVisible();
  await page.locator('[data-choice=cancel]').click();
  expect((await data(page)).project).toEqual(before.project);
  await page.locator('#set-root').click();
  await page.locator('[data-choice=detach]').click();
  let state = await data(page);
  expect(state.project.extensions['card-atlas:mind-map'].rootId).toBe('english-s-use');
  expect(state.history).toBe(before.history + 1);
  await page.locator('[data-action=undo]').click();
  expect((await data(page)).project).toEqual(before.project);
  // Undo closes the dock; reopen the card's Detail to reach Delete.
  await page.locator('.graph-card[data-id=english-s-use]').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Format', exact: true }).click();
  await page.locator('#delete').click();
  expect((await data(page)).project.cards.length).toBe(12);
  await expect(page.locator('#detail-panel')).not.toBeVisible();
  await page.locator('[data-action=undo]').click();
  expect((await data(page)).project).toEqual(before.project);
});
test('Mind Map drag duplicate delete and Focus remain atomic', async ({ page }) => {
  await sample(page);
  await view(page, 'mind');
  await openRow(page, page.locator('.card-row[data-card-id=illustration]'));
  await projectAction(page, 'focus');
  await page.locator('[data-action=close]').click();
  const before = await data(page),
    box = await page.locator('.graph-card[data-id=illustration]').boundingBox();
  await page.mouse.move(box.x + 40, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 90, { steps: 8 });
  await page.mouse.up();
  const moved = await data(page);
  expect(moved.project.cards).toEqual(before.project.cards);
  expect(moved.project.extensions['card-atlas:views'].mindMap.positions.illustration).not.toEqual(
    before.project.extensions['card-atlas:views'].mindMap.positions.illustration,
  );
  await projectAction(page, 'undo');
  await openRow(page, page.locator('.card-row[data-card-id=illustration]'));
  await page.getByRole('button', { name: 'Format', exact: true }).click();
  await page.locator('#duplicate').click();
  await expect(page.locator('.graph-card')).toHaveCount(14);
  const duplicate = await data(page);
  expect(duplicate.project.cards.at(-1).extensions['card-atlas:node'].kind).toBe('image');
  expect(
    duplicate.project.extensions['card-atlas:views'].mindMap.positions[
      duplicate.project.cards.at(-1).id
    ],
  ).toEqual({
    x: before.project.extensions['card-atlas:views'].mindMap.positions.illustration.x + 36,
    y: before.project.extensions['card-atlas:views'].mindMap.positions.illustration.y + 36,
  });
  await page.locator('#delete').click();
  await expect(page.locator('.graph-card')).toHaveCount(13);
  await projectAction(page, 'undo');
  await expect(page.locator('.graph-card')).toHaveCount(14);
});
test('opt-in recovery restores Mind Map draft and geometry; disable removes storage', async ({
  page,
}) => {
  await sample(page);
  await projectAction(page, 'recovery');
  await page.locator('[data-choice=enable]').click();
  await view(page, 'mind');
  await format(page);
  await page.locator('input[name=width]').fill('360');
  await expect(page.locator('#save-state')).toContainText('Unapplied changes');
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.locator('#modal')).toBeVisible();
  await page.locator('[data-choice=restore]').click();
  await expect(page.locator('#map-view')).toHaveAttribute('data-active-view', 'mind');
  await expect(page.locator('input[name=width]')).toHaveValue('360');
  await discardDraft(page);
  // The docked inspector stays open after Discard and hides the Detail tools; close it first.
  await page.locator('#inspector-close').click();
  await projectAction(page, 'recovery');
  await page.locator('[data-choice=disable]').click();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('relation branch validation rejects second parent; image connector stays atomic', async ({
  page,
}) => {
  await sample(page);
  await page.evaluate(async () => {
    const { adapter } = await import('/assets/js/app.js');
    await adapter.callbacks.select({ kind: 'relation', id: 'cross-1' });
  });
  await page.locator('select[name=mind-kind]').selectOption('branch');
  await applyAndContinue(page, page.locator('.editor button[type=submit]'));
  await expect(page.locator('.form-errors')).not.toBeEmpty();
  expect(
    (await data(page)).project.relations.find((r) => r.id === 'cross-1').extensions[
      'card-atlas:mind-map'
    ].kind,
  ).toBe('reference');
  await discardDraft(page);
  // The relation editor is a docked inspector that stays open after Discard; close it first.
  await page.locator('#inspector-close').click();
  await openRow(page, page.locator('.card-row[data-card-id=illustration]'));
  await projectAction(page, 'focus');
  const before = await data(page);
  await page.locator('[data-action=close]').click();
  const handle = await page.locator('.graph-card[data-id=illustration] .connector').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  const empty = await page.evaluate(() => {
    const rect = document.querySelector('#canvas-region').getBoundingClientRect();
    for (let y = rect.top + 20; y < rect.bottom - 80; y += 30)
      for (let x = rect.left + 20; x < rect.right - 20; x += 30) {
        const el = document.elementFromPoint(x, y);
        if (!el?.closest('.graph-card,button,select')) return { x, y };
      }
    throw Error('No empty drop point');
  });
  await page.mouse.move(empty.x, empty.y, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('.graph-card')).toHaveCount(14);
  const after = await data(page);
  expect(after.history).toBe(before.history + 1);
  expect(after.project.relations.length).toBe(before.project.relations.length + 1);
  await projectAction(page, 'undo');
  expect((await data(page)).project).toEqual(before.project);
});
