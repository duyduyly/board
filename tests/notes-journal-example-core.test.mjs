import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { stage } from '../assets/js/json/validator.js';
import { ownerOf } from '../assets/js/graph/card-scope.js';
import { TIMELINE } from '../assets/js/graph/timeline.js';
import {
  cardGroups,
  frameBounds,
  groupCardIds,
  groupIssues,
  groupTree,
} from '../assets/js/graph/card-groups.js';

const DIR = 'assets/data/templates/';
const CARD_SIZE = 260;
const BRACKET = /\[[^\]]+\]/;
const OUTER_GROUPS = ['Ghi nhanh', 'Việc tuần này', 'Nhật ký', 'Tài liệu tham khảo'];

async function load(name) {
  const result = stage(await fs.readFile(`${DIR}${name}.json`, 'utf8'));
  assert.deepEqual(result.errors, [], name);
  return result.project;
}

// refresh-example-documents may append an extra *-detail-components card; it is not part of the layout.
const contentCards = (project) => project.cards.filter((c) => !c.id.endsWith('-detail-components'));
const extensionOf = (card, key) => card.extensions?.[`card-atlas:${key}`];
const cardById = (project, id) => project.cards.find((c) => c.id === id);
const outerGroups = (project) => cardGroups(project).filter((g) => !g.parentId);
const guideSteps = (card) =>
  extensionOf(card, 'document')
    .components.filter((c) => c.tag === 'ol')
    .flatMap((c) => c.children.map((li) => li.children[0]));

function assertSharedShape(project, prefix) {
  assert.deepEqual(stage(JSON.stringify(project)).project, project, 'round-trip');
  for (const card of contentCards(project)) {
    assert.ok(card.id.startsWith(prefix), card.id);
    assert.equal(extensionOf(card, 'document').format, 'html-bs5', card.id);
    assert.deepEqual(card.size, { width: CARD_SIZE, height: CARD_SIZE }, card.id);
    assert.equal(extensionOf(card, 'owner'), undefined, card.id);
  }
  assert.equal(project.extensions[TIMELINE], undefined, 'no Timeline');
  assert.deepEqual(
    outerGroups(project).map((g) => g.title),
    OUTER_GROUPS,
  );
  assert.deepEqual(groupIssues(project), []);
}

function assertFramesApart(project) {
  const rects = new Map(project.cards.map((card) => [card.id, card]));
  const { byId, children } = groupTree(project);
  const boundsOf = (id) =>
    frameBounds(rects, byId.get(id).cardIds, [...(children.get(id) || [])].map(boundsOf));
  const overlap = (a, b) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const frames = outerGroups(project).map((group) => ({ group, box: boundsOf(group.id) }));
  for (const [i, a] of frames.entries())
    for (const b of frames.slice(i + 1))
      assert.ok(!overlap(a.box, b.box), `${a.group.id} vs ${b.group.id}`);
  for (const { group, box } of frames) {
    const inside = new Set(groupCardIds(project, group.id));
    for (const card of project.cards.filter((c) => !ownerOf(c) && !inside.has(c.id)))
      assert.ok(!overlap(box, { ...card.position, ...card.size }), `${group.id} covers ${card.id}`);
  }
}

test('notes-journal stages, round-trips and groups the notes into four frames', async () => {
  const project = await load('notes-journal');
  assertSharedShape(project, 'nj-');
  assertFramesApart(project);
  assert.equal(project.metadata.title, 'Sổ ghi chép tuần');
  const counts = outerGroups(project).map((g) => groupCardIds(project, g.id).length);
  assert.deepEqual(counts, [2, 3, 3, 2]);
});

test('notes-journal shows status, a comment, dates and one pinned rule note', async () => {
  const project = await load('notes-journal');
  const cards = contentCards(project);
  const statuses = cards.map((c) => extensionOf(c, 'status')?.value).filter(Boolean);
  assert.deepEqual(statuses.sort(), ['done', 'in-progress', 'new']);
  assert.equal(cards.filter((c) => extensionOf(c, 'comments')).length, 1);
  assert.equal(cards.filter((c) => extensionOf(c, 'metadata')?.createdDate).length, 3);
  const pinned = cards.filter((c) => extensionOf(c, 'metadata')?.pinned);
  assert.deepEqual(
    pinned.map((c) => c.id),
    ['nj-rules'],
  );
  assert.ok(!outerGroups(project).some((g) => groupCardIds(project, g.id).includes('nj-rules')));
  assert.equal(cards.filter((c) => extensionOf(c, 'schedule')).length, 0);
  const labels = project.relations.map((r) => r.label);
  assert.ok(labels.includes('thành việc') && labels.includes('tham khảo'));
});

test('notes-journal guide quotes the visible Vietnamese labels', async () => {
  const project = await load('notes-journal');
  const vi = await fs.readFile('assets/js/i18n/vi.js', 'utf8');
  const steps = guideSteps(cardById(project, 'nj-guide')).join('\n');
  for (const label of [
    'Tạo nhóm',
    'Thêm vào nhóm…',
    'Đang làm',
    'Xong',
    'Comment',
    'Thêm',
    'Bỏ ghim note',
    'Tìm note',
  ])
    assert.ok(steps.includes(`"${label}"`) && vi.includes(`'${label}'`), label);
  for (const glyph of ['↗', '↶']) assert.ok(steps.includes(glyph), glyph);
  assert.ok(!steps.includes('"Trạng thái"'), 'status changes on the card chip, not in Detail');
});

test('notes-journal-blank is a placeholder skeleton with a fill-in guide', async () => {
  const project = await load('notes-journal-blank');
  assertSharedShape(project, 'njb-');
  assertFramesApart(project);
  assert.equal(project.metadata.title, '[Tên sổ ghi chép]');
  const titles = contentCards(project).map((c) => c.title);
  for (const title of ['[Ý tưởng]', '[Việc cần làm]', '[Ngày · điều đã học]', '[Nguồn tham khảo]'])
    assert.ok(titles.includes(title), title);
  for (const group of outerGroups(project))
    assert.ok(groupCardIds(project, group.id).length >= 1, group.id);
  for (const card of contentCards(project)) {
    for (const key of ['status', 'schedule', 'comments'])
      assert.equal(extensionOf(card, key), undefined, `${card.id} ${key}`);
    if (card.id !== 'njb-guide') assert.match(card.title, BRACKET, card.id);
  }
  const guide = cardById(project, 'njb-guide');
  assert.equal(guide.title, 'Cách điền mẫu');
  const steps = guideSteps(guide).join('\n');
  for (const hint of ['ngoặc vuông', 'Thêm vào nhóm…', 'Tạo nhóm', 'gõ "["', 'xóa note'])
    assert.ok(steps.includes(hint), hint);
});
