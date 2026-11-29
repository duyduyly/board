import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stage, serialize } from '../assets/js/json/validator.js';
import { ownerOf } from '../assets/js/graph/card-scope.js';
import {
  frameBounds,
  groupCardIds,
  groupDepth,
  groupIssues,
  groupTree,
} from '../assets/js/graph/card-groups.js';

const SYSTEM = 'assets/data/templates/system-architecture.json';
const BLANK = 'assets/data/templates/system-architecture-blank.json';
const TIMELINE = 'card-atlas:timeline';
const GROUPS = 'card-atlas:groups';

const load = (path) => {
  const staged = stage(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
  assert.deepEqual(staged.errors, []);
  return staged.project;
};
const byId = (project, id) => project.cards.find((card) => card.id === id);
const groupList = (project) => project.extensions[GROUPS].groups;
const linkCount = (project) =>
  groupList(project).reduce((sum, group) => sum + (group.links || []).length, 0);
const documentOf = (card) => card.extensions['card-atlas:document'];
const overlap = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const path of [SYSTEM, BLANK]) {
  test(`${path} stages cleanly, round-trips and has no Timeline`, () => {
    const project = load(path);
    const again = stage(serialize(project));
    assert.deepEqual(again.errors, []);
    assert.deepEqual(again.project, project);
    assert.deepEqual(groupIssues(project), []);
    assert.equal(project.extensions[TIMELINE], undefined);
    for (const card of project.cards) assert.equal(documentOf(card).format, 'html-bs5', card.id);
  });
}

test('system-architecture nests groups three levels deep around an empty root group', () => {
  const project = load(SYSTEM);
  const { byId: groupById, children } = groupTree(project);
  const depths = groupList(project).map((group) => groupDepth(project, group.id));
  assert.equal(Math.max(...depths), 3);
  const system = groupById.get('sa-g-system');
  assert.deepEqual(system.cardIds, []);
  assert.deepEqual([...children.get('sa-g-system')].sort(), ['sa-g-backend', 'sa-g-frontend']);
  assert.equal(groupById.get('sa-g-core').parentId, 'sa-g-backend');
  for (const group of groupList(project)) assert.ok(group.description, group.id);
  const outer = groupList(project).filter((group) => !group.parentId);
  assert.deepEqual(outer.map((group) => group.id).sort(), [
    'sa-g-data',
    'sa-g-external',
    'sa-g-system',
  ]);
});

test('system-architecture has two group links from notes outside every frame', () => {
  const project = load(SYSTEM);
  assert.equal(linkCount(project), 2);
  const frontend = groupList(project).find((group) => group.id === 'sa-g-frontend');
  const system = groupList(project).find((group) => group.id === 'sa-g-system');
  assert.equal(frontend.links[0].source, 'sa-customer');
  assert.equal(system.links[0].source, 'sa-ops');
  for (const id of ['sa-customer', 'sa-ops'])
    assert.ok(!groupList(project).some((group) => group.cardIds.includes(id)), id);
});

test('system-architecture types its relations with distinct line styles and descriptions', () => {
  const project = load(SYSTEM);
  const lineByType = new Map();
  for (const relation of project.relations) {
    assert.ok(relation.label && relation.description, relation.id);
    lineByType.set(relation.type, relation.style.line);
  }
  assert.deepEqual(Object.fromEntries(lineByType), {
    calls: 'solid',
    event: 'dashed',
    dependency: 'dotted',
  });
  const labels = new Set(project.relations.map((relation) => relation.label));
  assert.deepEqual([...labels].sort(), ['gọi API', 'phát sự kiện', 'đọc/ghi']);
});

test('system-architecture documents the diagram, one status and one comment', () => {
  const project = load(SYSTEM);
  const overview = documentOf(byId(project, 'sa-overview'));
  const blocks = JSON.stringify(overview.components);
  assert.match(blocks, /language-mermaid/);
  assert.match(blocks, /flowchart/);
  assert.match(blocks, /"table"/);
  assert.equal(byId(project, 'sa-payment').extensions['card-atlas:status'].value, 'in-progress');
  assert.equal(byId(project, 'sa-queue').extensions['card-atlas:comments'].items.length, 1);
  assert.equal(byId(project, 'sa-guide').title, 'Thử nhanh');
});

test('system-architecture frames overlap neither each other nor outside notes', () => {
  const project = load(SYSTEM);
  const rects = new Map(project.cards.map((card) => [card.id, card]));
  const { byId: groupById, children } = groupTree(project);
  // Frames as the canvas draws them: a parent frame encloses its subgroup frames.
  const boundsOf = (id) =>
    frameBounds(rects, groupById.get(id).cardIds, [...(children.get(id) || [])].map(boundsOf));
  const outer = groupList(project).filter((group) => !group.parentId);
  const frames = outer.map((group) => ({ group, box: boundsOf(group.id) }));
  for (const [i, a] of frames.entries())
    for (const b of frames.slice(i + 1))
      assert.ok(!overlap(a.box, b.box), a.group.id + ' vs ' + b.group.id);
  for (const { group, box } of frames) {
    const inside = new Set(groupCardIds(project, group.id));
    for (const card of project.cards.filter((c) => !ownerOf(c) && !inside.has(c.id)))
      assert.ok(!overlap(box, { ...card.position, ...card.size }), group.id + ' covers ' + card.id);
  }
  // Sibling subgroups inside the system frame must stay apart too.
  const siblings = ['sa-g-frontend', 'sa-g-backend'].map(boundsOf);
  assert.ok(!overlap(siblings[0], siblings[1]));
});

test('system-architecture-blank is a placeholder template with one group link', () => {
  const project = load(BLANK);
  assert.equal(project.metadata.title, '[Tên hệ thống]');
  assert.equal(linkCount(project), 1);
  assert.equal(groupList(project).find((g) => g.id === 'sab-g-ui').links[0].source, 'sab-user');
  assert.deepEqual(groupTree(project).byId.get('sab-g-system').cardIds, []);
  assert.deepEqual(
    groupList(project)
      .map((group) => group.title)
      .sort(),
    ['[Dịch vụ ngoài]', '[Dịch vụ]', '[Dữ liệu]', '[Giao diện]', '[Hệ thống]'],
  );
  for (const group of groupList(project)) assert.match(group.description, /^\[.+\]$/, group.id);
  for (const card of project.cards.filter((c) => !/-guide$|-detail-components$/.test(c.id))) {
    assert.match(card.title, /^\[.+\]$/, card.id);
    assert.equal(card.extensions['card-atlas:status'], undefined, card.id);
    assert.equal(card.extensions['card-atlas:comments'], undefined, card.id);
  }
  assert.equal(byId(project, 'sab-guide').title, 'Cách điền mẫu');
  assert.deepEqual(project.relations.map((relation) => relation.type).sort(), [
    'calls',
    'dependency',
  ]);
});
