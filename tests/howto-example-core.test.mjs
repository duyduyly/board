import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { stage, serialize } from '../assets/js/json/validator.js';

const FEATURES = [
  'ht-note-board',
  'ht-mind-map',
  'ht-timeline',
  'ht-groups',
  'ht-node-boards',
  'ht-documents',
  'ht-status',
  'ht-save',
];
const SECTIONS = ['Khi nào dùng', 'Cách làm tốt', 'Tránh', 'Thử ngay', 'Xem mẫu'];

const text = await fs.readFile(
  new URL('../assets/data/templates/howto.json', import.meta.url),
  'utf8',
);
const { project, errors } = stage(text);

const cardOf = (id) => project.cards.find((card) => card.id === id);
const headings = (card) =>
  card.extensions['card-atlas:document'].components
    .filter((c) => c.tag === 'h2')
    .map((c) => c.children[0]);

test('howto map stages and round-trips', () => {
  assert.deepEqual(errors, []);
  const again = stage(serialize(project));
  assert.deepEqual(again.errors, []);
  assert.deepEqual(again.project, project);
});

test('Mind root is ht-root with the eight branches and the guide', () => {
  assert.equal(project.extensions['card-atlas:mind-map'].rootId, 'ht-root');
  const branches = project.relations
    .filter(
      (r) => r.source === 'ht-root' && r.extensions?.['card-atlas:mind-map']?.kind === 'branch',
    )
    .map((r) => r.target)
    // The refresh script hangs its Detail components sample off the root.
    .filter((id) => !id.endsWith('-detail-components'));
  assert.deepEqual(branches.sort(), [...FEATURES, 'ht-guide'].sort());
});

test('the map has no groups (their frames would overlap in the Mind Map view)', () => {
  assert.equal(project.extensions['card-atlas:groups'], undefined);
});

test('every card is an html-bs5 document with Mind position and size', () => {
  const mind = project.extensions['card-atlas:views'].mindMap;
  for (const card of project.cards) {
    assert.equal(card.extensions['card-atlas:document'].format, 'html-bs5', card.id);
    assert.ok(mind.positions[card.id], card.id);
    assert.ok(mind.sizes[card.id], card.id);
  }
});

test('each feature branch has the five best-practice sections', () => {
  for (const id of FEATURES) assert.deepEqual(headings(cardOf(id)), SECTIONS, id);
  assert.ok(cardOf('ht-guide'));
});

test('the map has no Timeline', () => {
  assert.equal(project.extensions['card-atlas:timeline'], undefined);
});

test('card set is the root, the guide and the features (a detail-components card may be added)', () => {
  const extra = project.cards
    .map((card) => card.id)
    .filter((id) => id !== 'ht-root' && id !== 'ht-guide' && !FEATURES.includes(id));
  for (const id of extra) assert.match(id, /-detail-components$/);
});
