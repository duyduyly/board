import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BULK_LIMITS,
  applyBulkFormat,
  bulkFormatValues,
  bulkPatchIssues,
} from '../assets/js/graph/bulk-format.js';
import { QUICK_BACKGROUNDS, setQuickBackground } from '../assets/js/graph/card-quick-color.js';
import { TYPOGRAPHY } from '../assets/js/graph/card-typography.js';
import { CARD_META } from '../assets/js/graph/card-metadata.js';
import { geometry, VIEWS } from '../assets/js/graph/mind-map.js';
import { APPEARANCE } from '../assets/js/detail/appearance.js';
import { blank, serialize, stage } from '../assets/js/json/validator.js';
import { newCard, ProjectStore } from '../assets/js/store/project-store.js';

const project = (count = 3) => {
  const p = blank();
  for (let i = 0; i < count; i++) p.cards.push(newCard({ x: i * 300, y: 0 }, `Note ${i}`));
  return p;
};
const ids = (p) => p.cards.map((c) => c.id);
const sized = { measure: () => ({ width: 300, height: 200 }) };
const opts = { view: 'card', ...sized };

test('values report common and mixed effective values, uppercased, pinned excluded', () => {
  const p = project();
  p.cards[0].style.backgroundColor = '#abcdef';
  p.cards[1].style.backgroundColor = '#ABCDEF';
  p.cards[2].style.backgroundColor = '#000000';
  p.cards[2].extensions[CARD_META] = { pinned: true };
  const v = bulkFormatValues(p.cards);
  assert.equal(v.backgroundColor, '#ABCDEF');
  assert.equal(v.borderWidth, 1);
  assert.equal(v.fontFamily, 'system');
  assert.deepEqual(v.fontSize, { title: 20, summary: 14, type: 9 });
  p.cards[1].extensions[TYPOGRAPHY].title.fontSize = 22;
  p.cards[1].style.borderColor = '#111111';
  const mixed = bulkFormatValues(p.cards);
  assert.equal(mixed.fontSize.title, null);
  assert.equal(mixed.fontSize.summary, 14);
  assert.equal(mixed.borderColor, null);
  assert.equal(bulkFormatValues([]).backgroundColor, null);
  assert.equal(mixed.first.borderColor, p.cards[0].style.borderColor.toUpperCase());
});

test('an unset colour is distinct from a mixed one and mixed exposes the first note', () => {
  const p = project(2);
  delete p.cards[0].style.backgroundColor;
  delete p.cards[1].style.backgroundColor;
  assert.equal(bulkFormatValues(p.cards).backgroundColor, '');
  p.cards[1].style.backgroundColor = '#123456';
  const v = bulkFormatValues(p.cards);
  assert.equal(v.backgroundColor, null);
  assert.equal(v.first.backgroundColor, undefined);
  p.cards[0].style.backgroundColor = '#abcdef';
  assert.equal(bulkFormatValues(p.cards).first.backgroundColor, '#ABCDEF');
});

test('text colour is common only when the card colour and per-field colours agree', () => {
  const p = project(2);
  assert.equal(bulkFormatValues(p.cards).textColor, '#23332D');
  p.cards[0].extensions[TYPOGRAPHY].title.color = '#FF0000';
  assert.equal(bulkFormatValues(p.cards).textColor, null);
  p.cards[1].extensions[TYPOGRAPHY].title = { color: '#ff0000' };
  p.cards[0].style.textColor = p.cards[1].style.textColor = '#FF0000';
  assert.equal(bulkFormatValues(p.cards).textColor, '#FF0000');
});

test('changed-only: untouched properties and equal values are not written', () => {
  const p = project();
  const before = structuredClone(p);
  const r = applyBulkFormat(
    p,
    ids(p),
    { backgroundColor: p.cards[0].style.backgroundColor.toLowerCase() },
    opts,
  );
  assert.deepEqual(r, { changed: 0, pinned: 0, refitted: 0 });
  assert.deepEqual(p, before);
  const r2 = applyBulkFormat(p, ids(p), { borderWidth: 3 }, opts);
  assert.equal(r2.changed, 3);
  assert.equal(p.cards[0].extensions[APPEARANCE].borderWidth, 3);
  assert.equal(p.cards[0].style.backgroundColor, before.cards[0].style.backgroundColor);
  assert.deepEqual(p.cards[0].extensions[TYPOGRAPHY], before.cards[0].extensions[TYPOGRAPHY]);
  assert.equal(applyBulkFormat(p, ids(p), { borderWidth: 3 }, opts).changed, 0);
});

test('pinned notes are skipped and counted', () => {
  const p = project();
  p.cards[1].extensions[CARD_META] = { pinned: true };
  const before = structuredClone(p.cards[1]);
  const r = applyBulkFormat(p, ids(p), { borderColor: '#123456' }, opts);
  assert.deepEqual(r, { changed: 2, pinned: 1, refitted: 0 });
  assert.deepEqual(p.cards[1], before);
  assert.equal(p.cards[0].style.borderColor, '#123456');
});

test('colours clear transparency and are stored uppercase', () => {
  const p = project(2);
  p.cards[0].extensions[APPEARANCE] = { backgroundTransparent: true, borderTransparent: true };
  p.cards[1].style.backgroundColor = '#112233';
  const r = applyBulkFormat(
    p,
    ids(p),
    { backgroundColor: '#112233', borderColor: '#aabbcc' },
    opts,
  );
  assert.equal(r.changed, 2);
  assert.equal(p.cards[0].style.backgroundColor, '#112233');
  assert.equal(p.cards[0].style.borderColor, '#AABBCC');
  assert.equal(p.cards[0].extensions[APPEARANCE].backgroundTransparent, false);
  assert.equal(p.cards[0].extensions[APPEARANCE].borderTransparent, false);
});

test('background matches the quick colour result for the same swatch', () => {
  const swatch = QUICK_BACKGROUNDS.find((c) => c.id === 'sage');
  const a = project(1);
  const b = structuredClone(a);
  a.cards[0].extensions[APPEARANCE] = { backgroundTransparent: true };
  b.cards[0].extensions[APPEARANCE] = { backgroundTransparent: true };
  setQuickBackground(a.cards[0], 'sage');
  a.cards[0].extensions[APPEARANCE].backgroundTransparent = false;
  applyBulkFormat(b, ids(b), { backgroundColor: swatch.value }, opts);
  assert.equal(b.cards[0].style.backgroundColor, a.cards[0].style.backgroundColor);
  assert.equal(b.cards[0].extensions[APPEARANCE].backgroundTransparent, false);
});

test('text colour sets the card colour and overwrites only existing per-field colours', () => {
  const p = project(2);
  p.cards[0].extensions[TYPOGRAPHY].title.color = '#FF0000';
  applyBulkFormat(p, ids(p), { textColor: '#00ff00' }, opts);
  for (const c of p.cards) assert.equal(c.style.textColor, '#00FF00');
  assert.equal(p.cards[0].extensions[TYPOGRAPHY].title.color, '#00FF00');
  assert.equal('color' in p.cards[0].extensions[TYPOGRAPHY].summary, false);
  assert.equal('color' in p.cards[1].extensions[TYPOGRAPHY].title, false);
});

test('font family and size are written per field only where they differ', () => {
  const p = project(2);
  p.cards[1].extensions[TYPOGRAPHY].title.fontSize = 30;
  const r = applyBulkFormat(p, ids(p), { fontFamily: 'serif', fontSize: { title: 30 } }, opts);
  assert.equal(r.changed, 2);
  assert.equal(p.cards[0].extensions[TYPOGRAPHY].title.fontSize, 30);
  assert.equal(p.cards[0].extensions[TYPOGRAPHY].type.fontFamily, 'serif');
  assert.equal(p.cards[0].extensions[TYPOGRAPHY].summary.fontSize, 14);
  assert.equal(applyBulkFormat(p, ids(p), { fontFamily: 'serif' }, opts).changed, 0);
});

test('Fit notes are refitted in the active view only', () => {
  for (const view of ['card', 'mind']) {
    const p = project(2);
    p.cards[0].extensions[APPEARANCE] = { sizeMode: 'fit' };
    const cardSizes = structuredClone(p.cards.map((c) => c.size));
    let calls = 0;
    const r = applyBulkFormat(
      p,
      ids(p),
      { fontSize: { title: 28 } },
      {
        view,
        measure: () => (calls++, { width: 333, height: 111 }),
      },
    );
    assert.equal(r.refitted, 1);
    assert.equal(calls, 1);
    const fitted = geometry(p, p.cards[0], view).size;
    assert.deepEqual(fitted, { width: 333, height: 111 });
    assert.deepEqual(
      geometry(p, p.cards[1], view).size,
      geometry(project(2), p.cards[1], view).size,
    );
    if (view === 'card') assert.equal(p.extensions?.[VIEWS]?.mindMap, undefined);
    else
      assert.deepEqual(
        p.cards.map((c) => c.size),
        cardSizes,
      );
  }
});

test('Fit notes whose text metrics are unchanged are not re-measured', () => {
  const p = project(1);
  p.cards[0].extensions[APPEARANCE] = { sizeMode: 'fit' };
  const r = applyBulkFormat(
    p,
    ids(p),
    { borderWidth: 2 },
    {
      view: 'card',
      measure: () => assert.fail('measure must not run'),
    },
  );
  assert.equal(r.refitted, 0);
});

test('fitOverflow names the failing note and the commit leaves the project untouched', () => {
  const p = project(3);
  for (const c of p.cards) c.extensions[APPEARANCE] = { sizeMode: 'fit' };
  const store = new ProjectStore();
  store.replace(p);
  const before = structuredClone(store.project);
  let seen = 0;
  const failing = () => {
    seen++;
    return seen === 2 ? null : { width: 300, height: 200 };
  };
  assert.throws(
    () =>
      store.commit((d) =>
        applyBulkFormat(d, ids(d), { fontSize: { title: 40 } }, { view: 'card', measure: failing }),
      ),
    (e) => e.message === 'fitOverflow' && e.cardId === p.cards[1].id,
  );
  assert.deepEqual(store.project, before);
});

test('one commit is one Undo/Redo step and the result stages cleanly', () => {
  const p = project();
  const store = new ProjectStore();
  store.replace(p);
  const before = structuredClone(store.project);
  store.commit((d) =>
    applyBulkFormat(
      d,
      ids(d),
      {
        backgroundColor: '#E3EFE8',
        borderColor: '#336699',
        borderWidth: 4,
        textColor: '#102030',
        fontFamily: 'mono',
        fontSize: { title: 24, summary: 12, type: 10 },
      },
      opts,
    ),
  );
  const after = structuredClone(store.project);
  assert.deepEqual(stage(serialize(store.project)).errors, []);
  store.undo();
  assert.deepEqual(store.project, before);
  store.redo();
  assert.deepEqual(store.project, after);
});

test('a 500 note Fit selection measures each note once', () => {
  const p = project(500);
  for (const c of p.cards) c.extensions[APPEARANCE] = { sizeMode: 'fit' };
  let calls = 0;
  const r = applyBulkFormat(
    p,
    ids(p),
    { fontFamily: 'serif' },
    {
      view: 'card',
      measure: () => (calls++, { width: 300, height: 200 }),
    },
  );
  assert.equal(calls, 500);
  assert.equal(r.refitted, 500);
});

test('patch issues name every invalid property', () => {
  assert.deepEqual(
    bulkPatchIssues({ backgroundColor: '#123456', borderWidth: 8, fontSize: { title: 72 } }),
    [],
  );
  assert.deepEqual(
    bulkPatchIssues({
      backgroundColor: 'red',
      borderColor: '#12345',
      textColor: 'url(x)',
      borderWidth: BULK_LIMITS.borderWidth[1] + 1,
      fontFamily: 'remote',
      fontSize: { title: 7, summary: 73, type: NaN, bogus: 12 },
    }),
    [
      'backgroundColor',
      'borderColor',
      'textColor',
      'borderWidth',
      'fontFamily',
      'fontSize.title',
      'fontSize.summary',
      'fontSize.type',
      'fontSize.bogus',
    ],
  );
  assert.deepEqual(bulkPatchIssues({ borderWidth: -1 }), ['borderWidth']);
});
