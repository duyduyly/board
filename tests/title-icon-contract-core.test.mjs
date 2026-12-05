import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { blank, serialize, stage } from '../assets/js/json/validator.js';
import { newCard } from '../assets/js/store/project-store.js';
import { selectionFile } from '../assets/js/json/selection-export.js';
import { nodeFile, mergeNode, addNodeProject, stageNode } from '../assets/js/json/node-transfer.js';
import { TITLE_ICON, ICON_LIMITS, titleIcon } from '../assets/js/graph/title-icon.js';

const b64 = (text) => Buffer.from(text).toString('base64');
const PNG = 'data:image/png;base64,' + b64('png-bytes');
const OTHER = 'data:image/webp;base64,' + b64('webp-bytes');
const SVG = 'data:image/svg+xml;base64,' + b64('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

function projectWith(value) {
  const p = blank();
  p.cards = [newCard({ x: 0, y: 0 })];
  if (value !== undefined) p.cards[0].extensions = { [TITLE_ICON]: value };
  return p;
}
const stageWith = (value) => stage(serialize(projectWith(value)));
const cardWith = (src) => {
  const card = projectWith(src === null ? undefined : { src }).cards[0];
  card.id = 'incoming';
  return card;
};

test('schema asset mirrors the title icon contract', async () => {
  const asset = JSON.parse(await fs.readFile('assets/data/project.schema.json', 'utf8'));
  const def = asset.$defs.card.properties.extensions.properties[TITLE_ICON];
  assert.deepEqual(def.required, ['src']);
  assert.equal(def.additionalProperties, false);
  assert.equal(def.properties.src.maxLength, ICON_LIMITS.dataUrl);
});

test('title icon round-trips through serialize and stage', () => {
  for (const src of [PNG, SVG]) {
    const text = serialize(projectWith({ src }));
    const staged = stage(text);
    assert.deepEqual(staged.errors, []);
    assert.equal(titleIcon(staged.project.cards[0]), src);
    assert.equal(serialize(staged.project), text);
  }
});

test('extra keys and invalid src are rejected', () => {
  assert.notDeepEqual(stageWith({ src: PNG, extra: 1 }).errors, []);
  assert.notDeepEqual(stageWith({}).errors, []);
  assert.notDeepEqual(stageWith('x').errors, []);
  assert.notDeepEqual(stageWith({ src: 'data:image/gif;base64,AAAA' }).errors, []);
  assert.notDeepEqual(stageWith({ src: 'https://example.com/a.png' }).errors, []);
  assert.notDeepEqual(
    stageWith({ src: 'data:image/png;base64,' + 'A'.repeat(ICON_LIMITS.dataUrl) }).errors,
    [],
  );
});

test('unsafe SVG is reported as titleIconInvalid', () => {
  const src = 'data:image/svg+xml;base64,' + b64('<svg><script>alert(1)</script></svg>');
  const { errors } = stageWith({ src });
  assert.ok(errors.some((e) => e.code === 'titleIconInvalid'));
});

test('selection export keeps the icon', () => {
  const p = projectWith({ src: PNG });
  const { text } = selectionFile(p, [p.cards[0].id]);
  assert.equal(titleIcon(stage(text).project.cards[0]), PNG);
});

test('mergeNode keeps the current icon without takeFormat and takes the incoming one with it', () => {
  const current = cardWith(PNG);
  const incoming = cardWith(OTHER);
  assert.equal(titleIcon(mergeNode(current, incoming).card), PNG);
  assert.equal(titleIcon(mergeNode(current, incoming, { takeFormat: true }).card), OTHER);
});

test('mergeNode with takeFormat removes the icon when the incoming card has none', () => {
  const merged = mergeNode(cardWith(PNG), cardWith(null), { takeFormat: true }).card;
  assert.equal(titleIcon(merged), null);
  assert.equal(titleIcon(mergeNode(cardWith(PNG), cardWith(null)).card), PNG);
});

test('node file and add keep the icon of a new node', () => {
  const p = projectWith({ src: SVG });
  const text = nodeFile(p, p.cards[0]);
  const source = stageNode(text).project;
  assert.equal(titleIcon(source.cards[0]), SVG);
  const next = addNodeProject(blank(), source, 'added', 'note', { x: 1, y: 2 });
  assert.equal(titleIcon(next.cards[0]), SVG);
});
