import { test, expect } from '@playwright/test';

const EDGE = 'card-atlas:edge';
const card = (id, x) => ({
  id,
  title: id,
  position: { x, y: 220 },
  size: { width: 180, height: 120 },
});
const project = (extensions) => ({
  version: '1.0',
  cards: [card('a', 50), card('b', 750), card('obstacle', 400)],
  relations: [{ id: 'r', source: 'a', target: 'b', label: 'link', extensions }],
});

async function open(page, p) {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'edge.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await page.locator('[data-choice=apply]').click();
  await expect(page.locator('.graph-card')).toHaveCount(p.cards.length);
}
const pathState = (page) =>
  page.evaluate(async () => {
    const { adapter, store } = await import('/assets/js/app.js');
    const e = adapter.cy.getElementById('r:r');
    const box = adapter.cy.getElementById('c:obstacle').empty()
      ? adapter.cy
          .nodes()
          .filter((n) => n.data('appId') === 'obstacle')[0]
          .boundingBox()
      : adapter.cy.getElementById('c:obstacle').boundingBox();
    return {
      undo: store.undoStack.length,
      stored: store.project.relations[0].extensions?.['card-atlas:edge'] ?? null,
      points: [e.sourceEndpoint(), ...(e.segmentPoints() || []), e.targetEndpoint()],
      box,
    };
  });
const crossesBox = ({ points, box }) =>
  points.slice(1).some((b, i) => {
    const a = points[i];
    const x1 = Math.min(a.x, b.x),
      x2 = Math.max(a.x, b.x),
      y1 = Math.min(a.y, b.y),
      y2 = Math.max(a.y, b.y);
    return x2 > box.x1 && x1 < box.x2 && y2 > box.y1 && y1 < box.y2;
  });

test('an orthogonal relation without a stored mode routes around the note in between and stays clean', async ({
  page,
}) => {
  await open(page, project({ [EDGE]: { route: 'orthogonal' } }));
  await page.locator('[data-action=fit]').click();
  await expect.poll(async () => (await pathState(page)).points.length).toBeGreaterThan(2);
  const state = await pathState(page);
  expect(crossesBox(state)).toBe(false);
  expect(state.undo).toBe(0);
  expect(state.stored).toEqual({ route: 'orthogonal' });
});

test('an orthogonal relation with stored corners keeps the manual route', async ({ page }) => {
  const corners = {
    axis: 'horizontal',
    source: { x: 120, y: 0 },
    target: { x: -120, y: 0 },
  };
  await open(page, project({ [EDGE]: { route: 'orthogonal', corners: { card: corners } } }));
  await page.locator('[data-action=fit]').click();
  const state = await pathState(page);
  expect(state.undo).toBe(0);
  expect(state.stored).toEqual({ route: 'orthogonal', corners: { card: corners } });
  expect(crossesBox(state)).toBe(true);
});
