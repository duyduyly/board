import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { stage } from '../assets/js/json/validator.js';
import { relationKind } from '../assets/js/graph/mind-map.js';

const DIR = 'assets/data/templates/';
const CARD_SIZE = 260;
const BRACKET = /\[[^\]]+\]/;

async function load(name) {
  const result = stage(await fs.readFile(`${DIR}${name}.json`, 'utf8'));
  assert.deepEqual(result.errors, [], name);
  return result.project;
}

// refresh-example-documents may append an extra *-detail-components card; it is not part of the tree.
const contentCards = (project) => project.cards.filter((c) => !c.id.endsWith('-detail-components'));
const extensionOf = (card, key) => card.extensions?.[`card-atlas:${key}`];
const documentTitles = (card) => extensionOf(card, 'document').components.map((c) => c.tag);

function assertSharedShape(project, prefix) {
  assert.deepEqual(stage(JSON.stringify(project)).project, project, 'round-trip');
  for (const card of contentCards(project)) {
    assert.ok(card.id.startsWith(prefix), card.id);
    assert.equal(extensionOf(card, 'document').format, 'html-bs5', card.id);
    assert.deepEqual(card.size, { width: CARD_SIZE, height: CARD_SIZE }, card.id);
  }
  const mind = project.extensions['card-atlas:views'].mindMap;
  assert.ok(project.extensions['card-atlas:mind-map'].rootId);
  for (const card of contentCards(project)) {
    assert.ok(mind.positions[card.id], `mind position ${card.id}`);
    assert.ok(mind.sizes[card.id], `mind size ${card.id}`);
  }
  const rects = contentCards(project).map((c) => ({ id: c.id, ...c.position }));
  for (const [i, a] of rects.entries())
    for (const b of rects.slice(i + 1))
      assert.ok(
        Math.abs(a.x - b.x) >= CARD_SIZE || Math.abs(a.y - b.y) >= CARD_SIZE,
        `Note Board overlap ${a.id} / ${b.id}`,
      );
}

const cardById = (project, id) => project.cards.find((c) => c.id === id);
// The refresh script adds a Detail components sample as one more branch of the root.
const branchEdges = (project) =>
  project.relations.filter(
    (r) => relationKind(r) === 'branch' && !r.target.endsWith('-detail-components'),
  );
const guideSteps = (card) =>
  extensionOf(card, 'document')
    .components.filter((c) => c.tag === 'ol')
    .flatMap((c) => c.children.map((li) => li.children[0]));

test('learn-topic stages, round-trips and has complete Mind geometry', async () => {
  const project = await load('learn-topic');
  assertSharedShape(project, 'lt-');
  assert.equal(project.metadata.title, 'Học Git cơ bản');
  assert.equal(project.extensions['card-atlas:mind-map'].rootId, 'lt-root');
  assert.equal(branchEdges(project).length, contentCards(project).length - 1);
  assert.ok(
    project.cards.some((c) => documentTitles(c).includes('pre')),
    'code block',
  );
  assert.ok(
    project.cards.some((c) => documentTitles(c).includes('table')),
    'table',
  );
});

test('learn-topic shows progress on leaves and keeps one reference relation', async () => {
  const project = await load('learn-topic');
  const withStatus = project.cards.filter((c) => extensionOf(c, 'status'));
  assert.ok(withStatus.length >= 5);
  assert.ok(new Set(withStatus.map((c) => extensionOf(c, 'status').value)).size >= 2);
  assert.equal(extensionOf(cardById(project, 'lt-guide'), 'status'), undefined);
  const references = project.relations.filter((r) => relationKind(r) === 'reference');
  assert.equal(references.length, 1);
  assert.equal(references[0].source, 'lt-mistakes');
  assert.equal(references[0].target, 'lt-merge');
});

test('learn-topic guide quotes the visible Vietnamese labels', async () => {
  const project = await load('learn-topic');
  const vi = await fs.readFile('assets/js/i18n/vi.js', 'utf8');
  const steps = guideSteps(cardById(project, 'lt-guide')).join('\n');
  for (const label of ['Sắp xếp Mind Map', 'Đang làm', 'Xong', 'Tìm note'])
    assert.ok(steps.includes(`"${label}"`) && vi.includes(`'${label}'`), label);
  // Icon buttons are named by their glyph; tooltip-only or Detail-field labels are not quoted.
  for (const glyph of ['↗', '↶']) assert.ok(steps.includes(glyph), glyph);
  assert.ok(!steps.includes('"Trạng thái"'), 'status changes on the card chip, not in Detail');
});

test('learn-topic-blank is a placeholder skeleton with a fill-in guide', async () => {
  const project = await load('learn-topic-blank');
  assertSharedShape(project, 'ltb-');
  assert.equal(project.extensions['card-atlas:mind-map'].rootId, 'ltb-root');
  assert.equal(branchEdges(project).length, contentCards(project).length - 1);
  assert.equal(project.relations.filter((r) => relationKind(r) === 'reference').length, 0);
  assert.equal(cardById(project, 'ltb-root').title, '[Chủ đề bạn đang học]');
  for (const card of contentCards(project)) {
    assert.equal(extensionOf(card, 'status'), undefined, card.id);
    assert.equal(extensionOf(card, 'schedule'), undefined, card.id);
    if (card.id !== 'ltb-guide') assert.match(card.title, BRACKET, card.id);
  }
  for (const n of [1, 2, 3])
    assert.equal(cardById(project, `ltb-concept-${n}`).summary, '[Giải thích bằng lời của bạn]');
  const guide = cardById(project, 'ltb-guide');
  assert.equal(guide.title, 'Cách điền mẫu');
  const steps = guideSteps(guide).join('\n');
  for (const hint of ['đổi tiêu đề', 'ngoặc vuông', 'thêm một nhánh', 'gõ "["', 'xóa note'])
    assert.ok(steps.includes(hint), hint);
});
