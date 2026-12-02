import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stage, serialize } from '../assets/js/json/validator.js';
import { timelineGroups } from '../assets/js/graph/timeline-groups.js';
import { ownerOf } from '../assets/js/graph/card-scope.js';
import {
  cardGroups,
  frameBounds,
  groupCardIds,
  groupIssues,
  groupTree,
} from '../assets/js/graph/card-groups.js';
import { cardSchedule, timelineInfo } from '../assets/js/graph/timeline.js';

const PLAN = 'assets/data/templates/project-plan.json';
const BLANK = 'assets/data/templates/project-plan-blank.json';

const load = (path) => {
  const staged = stage(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
  assert.deepEqual(staged.errors, []);
  return staged.project;
};
const sorted = (values) => [...values].sort();
const byId = (project, id) => project.cards.find((card) => card.id === id);

for (const path of [PLAN, BLANK]) {
  test(`${path} stages cleanly and round-trips`, () => {
    const project = load(path);
    const again = stage(serialize(project));
    assert.deepEqual(again.errors, []);
    assert.deepEqual(again.project, project);
    assert.deepEqual(groupIssues(project), []);
  });
}

test('project-plan shows exactly the three phase groups as nodes and risks as a chip', () => {
  const { groups, chips, otherIds, ungrouped } = timelineGroups(load(PLAN));
  const members = Object.fromEntries(groups.map((group) => [group.id, group.memberIds]));
  assert.deepEqual(sorted(Object.keys(members)), ['pp-g-build', 'pp-g-discover', 'pp-g-launch']);
  assert.deepEqual(sorted(members['pp-g-discover']), ['pp-kickoff', 'pp-research', 'pp-scope']);
  assert.deepEqual(sorted(members['pp-g-launch']), ['pp-launch', 'pp-measure', 'pp-test']);
  // Risks sits outside every group; its link makes it a chip of the launch group.
  assert.deepEqual(chips, [{ id: 'pp-risks', title: 'Rủi ro ra mắt', groupIds: ['pp-g-launch'] }]);
  assert.deepEqual(sorted(otherIds), ['pp-g-build', 'pp-g-discover']);
  assert.ok(ungrouped.includes('pp-later') && ungrouped.includes('pp-guide'));
  assert.ok(ungrouped.includes('pp-risks'));
});

test('project-plan carries the timeline info, dates and one blocked note with a comment', () => {
  const project = load(PLAN);
  const info = timelineInfo(project);
  assert.equal(info.title, 'Ra mắt website cửa hàng');
  assert.ok(info.description.startsWith('Bắt đầu: bấm nút “Note Board”'));
  assert.ok(info.description.length <= 500);
  const scheduled = project.cards.filter((card) => cardSchedule(card));
  assert.equal(scheduled.length, 9);
  for (const card of scheduled) assert.match(cardSchedule(card).start, /^2027-0[123]-/);
  assert.equal(cardSchedule(byId(project, 'pp-kickoff')).end, undefined);
  assert.equal(cardSchedule(byId(project, 'pp-launch')).end, undefined);
  for (const id of ['pp-risks', 'pp-later', 'pp-guide'])
    assert.equal(cardSchedule(byId(project, id)), null);
  assert.equal(byId(project, 'pp-payment').extensions['card-atlas:status'].value, 'blocked');
  assert.equal(byId(project, 'pp-payment').extensions['card-atlas:comments'].items.length, 1);
});

test('project-plan phase groups carry quick background colours and a manual status', () => {
  const groups = new Map(cardGroups(load(PLAN)).map((group) => [group.id, group]));
  assert.equal(groups.get('pp-g-discover').style.backgroundColor, '#E3EFE8');
  assert.equal(groups.get('pp-g-build').style.backgroundColor, '#E8F0FB');
  assert.equal(groups.get('pp-g-launch').style.backgroundColor, '#FFF1DF');
  assert.equal(groups.get('pp-g-launch').status, 'new');
});

test('project-plan design board owns its three screens', () => {
  const project = load(PLAN);
  for (const key of ['home', 'product', 'checkout'])
    assert.equal(ownerOf(byId(project, 'pp-design-' + key)), 'pp-design');
  assert.equal(project.cards.filter((card) => ownerOf(card)).length, 3);
});

test('project-plan frames overlap neither each other nor other notes', () => {
  const project = load(PLAN);
  const rects = new Map(project.cards.map((card) => [card.id, card]));
  const { byId: groupById } = groupTree(project);
  const overlap = (a, b) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const outer = cardGroups(project).filter((group) => !group.parentId);
  const frames = outer.map((group) => ({
    group,
    box: frameBounds(rects, groupById.get(group.id).cardIds),
  }));
  for (const [i, a] of frames.entries())
    for (const b of frames.slice(i + 1))
      assert.ok(!overlap(a.box, b.box), a.group.id + ' vs ' + b.group.id);
  for (const { group, box } of frames) {
    const inside = new Set(groupCardIds(project, group.id));
    // Other detail-components sample cards are tolerated only if they sit outside the frame.
    for (const card of project.cards.filter((c) => !ownerOf(c) && !inside.has(c.id))) {
      assert.ok(!overlap(box, { ...card.position, ...card.size }), group.id + ' covers ' + card.id);
    }
  }
});

test('project-plan-blank is an unscheduled template of placeholders', () => {
  const project = load(BLANK);
  assert.equal(project.metadata.title, '[Tên dự án]');
  assert.deepEqual(timelineInfo(project), {
    title: '[Tên dự án]',
    description:
      'Bắt đầu: bấm nút “Note Board” trên thanh công cụ rồi bấm ↗ ở note “Cách điền mẫu”. [Mục tiêu và thời hạn của dự án]',
  });
  assert.equal(project.cards.filter((card) => cardSchedule(card)).length, 0);
  for (const card of project.cards.filter((c) => !/-guide$|-detail-components$/.test(c.id)))
    assert.match(card.title, /^\[.+\]$/, card.id);
  assert.equal(project.relations.length, 2);
  assert.equal(ownerOf(byId(project, 'ppb-2-1-a')), 'ppb-2-1');
  assert.equal(ownerOf(byId(project, 'ppb-2-1-b')), 'ppb-2-1');
  const { groups } = timelineGroups(project);
  assert.deepEqual(sorted(groups.map((g) => g.id)), ['ppb-g-1', 'ppb-g-2', 'ppb-g-3']);
});
