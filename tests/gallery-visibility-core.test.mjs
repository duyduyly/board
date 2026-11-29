import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const catalog = JSON.parse(await fs.readFile('assets/data/template-catalog.json', 'utf8'));
const VISIBLE_IDS = [
  'howto',
  'learn-topic',
  'learn-topic-blank',
  'project-plan',
  'project-plan-blank',
  'notes-journal',
  'notes-journal-blank',
  'system-architecture',
  'system-architecture-blank',
  'group-atlas',
  'timeline-atlas',
];
const RETIRED_IDS = [
  'showcase',
  'learning-atlas',
  'personal',
  'english',
  'mind',
  'architecture',
  'roadmap',
  'timeline-plan',
  'journal',
  'mind-knowledge',
  'mind-project',
];
const CATEGORIES = ['personal', 'learning', 'work', 'project', 'mind'];
const visible = catalog.filter((item) => !item.hidden);

test('hidden is a boolean whenever it is present', () => {
  for (const item of catalog)
    if ('hidden' in item) assert.equal(typeof item.hidden, 'boolean', item.id);
});

test('the visible catalog is the intended list in the intended order', () => {
  assert.deepEqual(
    visible.map((item) => item.id),
    VISIBLE_IDS,
  );
});

test('the retired examples stay in the catalog but hidden', () => {
  for (const id of RETIRED_IDS)
    assert.equal(catalog.find((item) => item.id === id)?.hidden, true, id);
  assert.equal(catalog.length, VISIBLE_IDS.length + RETIRED_IDS.length);
});

test('every category keeps at least one visible entry', () => {
  for (const category of CATEGORIES)
    assert.ok(
      visible.some((item) => item.category === category),
      category,
    );
});

test('blank templates use placeholder titles, a guide note and no detail-components card', async () => {
  for (const item of catalog.filter((entry) => entry.id.endsWith('-blank'))) {
    const project = JSON.parse(await fs.readFile(item.path, 'utf8'));
    const guides = project.cards.filter((card) => card.id.endsWith('-guide'));
    assert.equal(guides.length, 1, item.id + ' guide');
    for (const card of project.cards.filter((entry) => !entry.id.endsWith('-guide')))
      assert.match(card.title, /\[.+\]/, item.id + ' ' + card.id);
    assert.equal(
      project.cards.some((card) => card.id.endsWith('-detail-components')),
      false,
      item.id,
    );
  }
});
