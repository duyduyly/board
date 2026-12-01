import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { stage, serialize } from '../assets/js/json/validator.js';
import { timelineGroups } from '../assets/js/graph/timeline-groups.js';
import { overviewLayout } from '../assets/js/graph/board-overview.js';
import { ownerOf } from '../assets/js/graph/card-scope.js';
import { MIND, mindRootOf, relationKind } from '../assets/js/graph/mind-map.js';
import {
  cardGroups,
  frameBounds,
  groupCardIds,
  groupDepth,
  groupIssues,
  groupTree,
} from '../assets/js/graph/card-groups.js';
import { TIMELINE, cardSchedule, timelineInfo } from '../assets/js/graph/timeline.js';
import vi from '../assets/js/i18n/vi.js';
import en from '../assets/js/i18n/en.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const load = (path) => {
  const staged = stage(read(path));
  assert.deepEqual(staged.errors, []);
  return staged.project;
};
const ext = (card, key) => card.extensions?.[`card-atlas:${key}`];
const withExt = (project, key) => project.cards.filter((card) => ext(card, key));
const sorted = (values) => [...values].sort();

const TIMELINE_ATLAS = 'assets/data/timeline-atlas-example.json';
const GROUP_ATLAS = 'assets/data/group-atlas-example.json';

for (const path of [TIMELINE_ATLAS, GROUP_ATLAS]) {
  test(`${path} stages cleanly and round-trips`, () => {
    const project = load(path);
    const again = stage(serialize(project));
    assert.deepEqual(again.errors, []);
    assert.deepEqual(again.project, project);
  });
}

test('timeline-atlas shows the outermost group frames as nodes and link sources as chips', () => {
  const project = load(TIMELINE_ATLAS);
  const { groups, chips, otherIds, ungrouped } = timelineGroups(project);
  const members = Object.fromEntries(groups.map((group) => [group.id, group.memberIds]));
  // The nested review group and the docs-board groups are not nodes.
  assert.deepEqual(sorted(Object.keys(members)), ['ta-g-phase-1', 'ta-g-phase-2', 'ta-g-phase-3']);
  assert.deepEqual(sorted(members['ta-g-phase-1']), [
    'ta-p1-codebase',
    'ta-p1-diagram',
    'ta-p1-http',
    'ta-phase-1',
  ]);
  assert.deepEqual(sorted(members['ta-g-phase-2']), [
    'ta-p2-api',
    'ta-p2-data',
    'ta-p2-review',
    'ta-p2-review-a',
    'ta-p2-review-b',
    'ta-phase-2',
  ]);
  assert.deepEqual(sorted(members['ta-g-phase-3']), [
    'ta-p3-demo',
    'ta-p3-docs',
    'ta-p3-mobile',
    'ta-phase-3',
  ]);
  // Only a link source outside any group is a chip; it points at the group it links to.
  assert.deepEqual(chips, [
    { id: 'ta-later', title: 'Ý tưởng mở rộng', groupIds: ['ta-g-phase-3'] },
  ]);
  assert.deepEqual(sorted(otherIds), ['ta-g-phase-1', 'ta-g-phase-2']);
  assert.deepEqual(sorted(ungrouped), [
    'ta-guide',
    'ta-later',
    'ta-root',
    'ta-root-detail-components',
  ]);
  const review = cardGroups(project).find((group) => group.id === 'ta-g-review');
  assert.equal(review.parentId, 'ta-g-phase-2');
  assert.deepEqual(groupIssues(project), []);
});

test('timeline-atlas project-board group frames overlap neither each other nor other notes', () => {
  const project = load(TIMELINE_ATLAS);
  const rects = new Map(project.cards.map((card) => [card.id, card]));
  const { byId } = groupTree(project);
  // Frames as the canvas draws them: a parent frame encloses its subgroup frames.
  const boundsOf = (id) =>
    frameBounds(
      rects,
      byId.get(id).cardIds,
      [...(groupTree(project).children.get(id) || [])].map(boundsOf),
    );
  const overlap = (a, b) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const outer = cardGroups(project).filter((group) => !group.parentId);
  const phases = outer.filter((group) => group.id.startsWith('ta-g-phase-'));
  assert.equal(phases.length, 3);
  const frames = phases.map((group) => ({ group, box: boundsOf(group.id) }));
  for (const [i, a] of frames.entries())
    for (const b of frames.slice(i + 1))
      assert.ok(!overlap(a.box, b.box), a.group.id + ' vs ' + b.group.id);
  for (const { group, box } of frames) {
    const inside = new Set(groupCardIds(project, group.id));
    for (const card of project.cards.filter((c) => !ownerOf(c) && !inside.has(c.id))) {
      const rect = { ...card.position, ...card.size };
      assert.ok(!overlap(box, rect), group.id + ' covers ' + card.id);
    }
  }
});

test('timeline-atlas has project and node-board Mind Map roots', () => {
  const project = load(TIMELINE_ATLAS);
  assert.equal(mindRootOf(project, null), 'ta-root');
  assert.deepEqual(project.extensions[MIND].boardRoots, { 'ta-p2-api': 'ta-p2-api-root' });
  const root = project.cards.find((card) => card.id === 'ta-p2-api-root');
  assert.equal(ownerOf(root), 'ta-p2-api');
});

test('timeline-atlas keeps the cross-phase link a reference and shows two board frames', () => {
  const project = load(TIMELINE_ATLAS);
  const link = project.relations.find(
    (r) => r.source === 'ta-p1-diagram' && r.target === 'ta-p3-docs',
  );
  assert.ok(link);
  assert.equal(relationKind(link), 'reference');
  assert.equal(overviewLayout(project).frames.length, 2);
});

test('timeline-atlas docs board nests groups and links one from the checklist', () => {
  const project = load(TIMELINE_ATLAS);
  const groups = cardGroups(project);
  const diagrams = groups.find((group) => group.id === 'ta-g-diagrams');
  assert.equal(diagrams?.parentId, 'ta-g-docs');
  const docs = groups.find((group) => group.id === 'ta-g-docs');
  assert.ok(docs.links.some((link) => link.source === 'ta-p3-docs-checklist'));
  for (const id of ['ta-p3-docs-checklist', ...docs.cardIds, ...diagrams.cardIds]) {
    assert.equal(ownerOf(project.cards.find((card) => card.id === id)), 'ta-p3-docs');
  }
  assert.deepEqual(groupIssues(project), []);
});

test('timeline-atlas carries timeline info, schedules, status, comments and a detail sample', () => {
  const project = load(TIMELINE_ATLAS);
  assert.ok(project.extensions[TIMELINE]);
  const info = timelineInfo(project);
  assert.ok(info.title && info.description);
  assert.ok(project.cards.some((card) => cardSchedule(card)?.end));
  assert.ok(project.cards.some((card) => cardSchedule(card) && !cardSchedule(card).end));
  assert.ok(withExt(project, 'status').length > 0);
  assert.ok(withExt(project, 'comments').length > 0);
  assert.ok(project.cards.some((card) => card.id === 'ta-root-detail-components'));
});

test('group-atlas has three nested levels with an empty top-level parent', () => {
  const project = load(GROUP_ATLAS);
  const groups = cardGroups(project);
  assert.equal(groups.length, 5);
  assert.equal(Math.max(...groups.map((group) => groupDepth(project, group.id))), 3);
  const product = groups.find((group) => group.id === 'ga-g-product');
  assert.equal(product.parentId, undefined);
  assert.deepEqual(product.cardIds, []);
  assert.ok(groups.some((group) => group.parentId === 'ga-g-product'));
  assert.ok(groups.some((group) => group.description));
  assert.deepEqual(groupIssues(project), []);
});

test('group-atlas links groups to notes and carries status, comments and a detail sample', () => {
  const project = load(GROUP_ATLAS);
  const links = cardGroups(project).flatMap((group) =>
    (group.links || []).map((link) => [link.source, group.id]),
  );
  assert.deepEqual(sorted(links.map((pair) => pair.join('>'))), [
    'ga-feedback>ga-g-ui',
    'ga-goal>ga-g-product',
  ]);
  assert.equal(withExt(project, 'status').length, 3);
  assert.equal(withExt(project, 'comments').length, 2);
  assert.ok(project.cards.some((card) => /detail-components/.test(card.id)));
  assert.equal(project.extensions?.[TIMELINE], undefined);
});

test('template catalog places the new examples and resolves every reference', () => {
  const catalog = JSON.parse(read('assets/data/template-catalog.json'));
  const ids = catalog.map((entry) => entry.id);
  assert.equal(ids.indexOf('timeline-atlas'), ids.indexOf('timeline-plan') + 1);
  assert.equal(ids.indexOf('group-atlas'), ids.indexOf('architecture') + 1);
  assert.equal(catalog[ids.indexOf('timeline-atlas')].category, 'project');
  assert.equal(catalog[ids.indexOf('group-atlas')].category, 'work');
  assert.equal(new Set(ids).size, ids.length);
  for (const entry of catalog) {
    assert.ok(vi[entry.titleKey], `vi ${entry.titleKey}`);
    assert.ok(en[entry.titleKey], `en ${entry.titleKey}`);
    assert.ok(existsSync(new URL(`../${entry.path}`, import.meta.url)), entry.path);
    assert.ok(existsSync(new URL(`../${entry.preview}`, import.meta.url)), entry.preview);
  }
});
