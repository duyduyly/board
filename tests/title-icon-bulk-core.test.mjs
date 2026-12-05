import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBulkFormat,
  bulkFormatValues,
  bulkPatchIssues,
} from '../assets/js/graph/bulk-format.js';
import { TITLE_ICON, titleIcon } from '../assets/js/graph/title-icon.js';
import { CARD_META } from '../assets/js/graph/card-metadata.js';
import { geometry, NODE } from '../assets/js/graph/mind-map.js';
import { APPEARANCE } from '../assets/js/detail/appearance.js';
import { blank } from '../assets/js/json/validator.js';
import { newCard } from '../assets/js/store/project-store.js';

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SVG =
  'data:image/svg+xml;base64,' +
  Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64');
const project = (count = 3) => {
  const p = blank();
  for (let i = 0; i < count; i++) p.cards.push(newCard({ x: i * 300, y: 0 }, `Note ${i}`));
  return p;
};
const ids = (p) => p.cards.map((c) => c.id);
const give = (card, src) => {
  card.extensions = { ...card.extensions, [TITLE_ICON]: { src } };
};
const opts = { view: 'card', measure: () => ({ width: 300, height: 200 }) };

test('values: common icon, all none and mixed', () => {
  const p = project();
  assert.equal(bulkFormatValues(p.cards).titleIcon, '');
  p.cards.forEach((c) => give(c, PNG));
  assert.equal(bulkFormatValues(p.cards).titleIcon, PNG);
  give(p.cards[1], SVG);
  assert.equal(bulkFormatValues(p.cards).titleIcon, null);
});

test('values ignore pinned notes', () => {
  const p = project();
  give(p.cards[2], PNG);
  p.cards[2].extensions[CARD_META] = { pinned: true };
  assert.equal(bulkFormatValues(p.cards).titleIcon, '');
});

test('issues flag an invalid src but accept null and valid data URLs', () => {
  assert.deepEqual(bulkPatchIssues({ titleIcon: PNG }), []);
  assert.deepEqual(bulkPatchIssues({ titleIcon: null }), []);
  assert.deepEqual(bulkPatchIssues({ titleIcon: 'https://x/y.png' }), ['titleIcon']);
  assert.deepEqual(bulkPatchIssues({ titleIcon: 5 }), ['titleIcon']);
});

test('apply sets only where different and removes with null', () => {
  const p = project();
  give(p.cards[0], PNG);
  const r = applyBulkFormat(p, ids(p), { titleIcon: PNG }, opts);
  assert.equal(r.changed, 2);
  assert.ok(p.cards.every((c) => titleIcon(c) === PNG));
  assert.equal(applyBulkFormat(p, ids(p), { titleIcon: PNG }, opts).changed, 0);
  give(p.cards[1], SVG);
  assert.equal(applyBulkFormat(p, ids(p), { titleIcon: null }, opts).changed, 3);
  assert.ok(p.cards.every((c) => titleIcon(c) === null));
  assert.equal(applyBulkFormat(p, ids(p), { titleIcon: null }, opts).changed, 0);
});

test('apply skips pinned notes', () => {
  const p = project();
  p.cards[1].extensions[CARD_META] = { pinned: true };
  const r = applyBulkFormat(p, ids(p), { titleIcon: PNG }, opts);
  assert.deepEqual([r.changed, r.pinned], [2, 1]);
  assert.equal(titleIcon(p.cards[1]), null);
});

test('fit notes whose icon changed are refitted in the active view', () => {
  const p = project(2);
  p.cards[0].extensions[APPEARANCE] = { sizeMode: 'fit' };
  const r = applyBulkFormat(p, ids(p), { titleIcon: PNG }, opts);
  assert.equal(r.refitted, 1);
  assert.deepEqual(geometry(p, p.cards[0], 'card').size, { width: 300, height: 200 });
  const again = applyBulkFormat(p, ids(p), { titleIcon: PNG }, opts);
  assert.equal(again.refitted, 0);
});

test('fitOverflow throws so the caller can discard the clone', () => {
  const p = project(1);
  p.cards[0].extensions[APPEARANCE] = { sizeMode: 'fit' };
  assert.throws(
    () => applyBulkFormat(p, ids(p), { titleIcon: PNG }, { view: 'card', measure: () => null }),
    { message: 'fitOverflow' },
  );
});

const asKind = (card, kind) => {
  card.extensions = { ...card.extensions, [NODE]: { kind } };
};

test('values and apply ignore picture notes for the title icon', () => {
  const p = project();
  asKind(p.cards[0], 'image');
  asKind(p.cards[1], 'image-text');
  give(p.cards[2], PNG);
  const values = bulkFormatValues(p.cards);
  assert.equal(values.titleIcon, PNG);
  assert.equal(values.titleIconNotes, 1);
  const r = applyBulkFormat(p, ids(p), { titleIcon: SVG, borderWidth: 3 }, opts);
  assert.equal(r.changed, 3);
  assert.equal(titleIcon(p.cards[0]), null);
  assert.equal(titleIcon(p.cards[1]), null);
  assert.equal(titleIcon(p.cards[2]), SVG);
});

test('only picture notes selected: no title icon target', () => {
  const p = project(2);
  p.cards.forEach((c) => asKind(c, 'image'));
  const values = bulkFormatValues(p.cards);
  assert.deepEqual([values.titleIcon, values.titleIconNotes], ['', 0]);
  assert.equal(applyBulkFormat(p, ids(p), { titleIcon: PNG }, opts).changed, 0);
});
