import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { timelineGroups } from '../assets/js/graph/timeline-groups.js';
import { GROUPS, removeGroup, updateGroup } from '../assets/js/graph/card-groups.js';
import { validate } from '../assets/js/json/validator.js';

const fixture = () =>
  JSON.parse(readFileSync(new URL('./fixtures/timeline-groups.json', import.meta.url), 'utf8'));
const card = (id, start, extensions = {}) => ({
  id,
  title: id,
  extensions: { ...(start ? { 'card-atlas:schedule': { start } } : {}), ...extensions },
});
const mini = (cards, groups) => ({
  cards,
  relations: [],
  extensions: groups ? { [GROUPS]: { groups } } : {},
});
const membersOf = (g, id) => g.groups.find((group) => group.id === id)?.memberIds;
const groupIds = (g) => g.groups.map((group) => group.id);
const groupOf = (p, id) => p.extensions[GROUPS].groups.find((g) => g.id === id);

test('fixture is a valid project', () => {
  assert.deepEqual(validate(fixture()).errors, []);
});

test('spec example: outer frame, nested frame and links, Timeline order, ungrouped', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(groupIds(g), ['grp-dev', 'grp-qa']);
  assert.equal(membersOf(g, 'grp-dev').length, 8);
  assert.deepEqual(
    new Set(membersOf(g, 'grp-dev')),
    new Set(['G1', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'u2']),
  );
  assert.deepEqual(membersOf(g, 'grp-qa'), ['t1', 't2', 't3', 'G2']);
  assert.deepEqual(new Set(g.ungrouped), new Set(['R', 'u1']));
  assert.equal(g.ungrouped.length, 2);
  assert.deepEqual(g.groupsOf.get('m5'), ['grp-dev']);
  assert.equal(g.groupsOf.has('u1'), false);
});

test('title and description come from the group, empty when missing, no rootId', () => {
  const g = timelineGroups(fixture());
  assert.equal(g.groups[0].title, 'Development');
  assert.equal(g.groups[0].description, 'Build and ship the core features.');
  assert.equal(g.groups[1].description, '');
  assert.equal('rootId' in g, false);
});

test('nested group creates no chip; its notes count for the outermost group', () => {
  const g = timelineGroups(fixture());
  assert.equal(groupIds(g).includes('grp-dev-test'), false);
  assert.ok(['m4', 'm5', 'm6'].every((id) => membersOf(g, 'grp-dev').includes(id)));
});

test('arrows of the outer group and of a nested group make their sources members', () => {
  const p = fixture();
  groupOf(p, 'grp-dev-test').links = [{ id: 'lk-u1', source: 'u1' }];
  const g = timelineGroups(p);
  assert.ok(membersOf(g, 'grp-dev').includes('u1'));
  assert.ok(membersOf(g, 'grp-dev').includes('u2'));
  assert.deepEqual(g.ungrouped, ['R']);
});

test('a note can belong to several groups through arrows', () => {
  const p = fixture();
  groupOf(p, 'grp-qa').links = [{ id: 'lk-m1', source: 'm1' }];
  const g = timelineGroups(p);
  assert.deepEqual(g.groupsOf.get('m1'), ['grp-dev', 'grp-qa']);
});

test('node-board groups never qualify and owner notes are never members', () => {
  const p = fixture();
  const g = timelineGroups(p);
  assert.equal(groupIds(g).includes('grp-board'), false);
  assert.equal(g.groupsOf.has('o1'), false);
  assert.equal(g.ungrouped.includes('o1'), false);
  groupOf(p, 'grp-dev').links.push({ id: 'lk-o1', source: 'o1' });
  assert.equal(membersOf(timelineGroups(p), 'grp-dev').includes('o1'), false);
});

test('Mind Map branches create no groups', () => {
  const p = fixture();
  p.relations.push({
    id: 'r-b',
    source: 'R',
    target: 'u1',
    extensions: { 'card-atlas:mind-map': { kind: 'branch' } },
  });
  delete p.extensions[GROUPS];
  assert.deepEqual(timelineGroups(p).groups, []);
});

test('without the groups extension nothing is grouped', () => {
  const p = fixture();
  delete p.extensions[GROUPS];
  const g = timelineGroups(p);
  assert.deepEqual(g.groups, []);
  assert.equal(g.groupsOf.size, 0);
  assert.equal(g.ungrouped.length, p.cards.length - 1);
  assert.equal(g.ungrouped.includes('o1'), false);
});

test('order: first member rank, ties keep groups array order, unscheduled last', () => {
  const p = mini(
    [card('a', '2026-01-02'), card('b', '2026-01-01'), card('c'), card('d', '2026-01-02')],
    [
      { id: 'g1', title: 'one', cardIds: ['a'] },
      { id: 'g2', title: 'two', cardIds: ['c'] },
      { id: 'g3', title: 'three', cardIds: ['b'] },
      { id: 'g4', title: 'four', cardIds: ['d', 'a'] },
    ],
  );
  const g = timelineGroups(p);
  assert.deepEqual(groupIds(g), ['g3', 'g1', 'g4', 'g2']);
  assert.deepEqual(membersOf(g, 'g4'), ['a', 'd']);
});

test('a parentId naming no group counts as outermost', () => {
  const p = mini(
    [card('a', '2026-01-01')],
    [{ id: 'g1', title: 'one', parentId: 'missing', cardIds: ['a'] }],
  );
  assert.deepEqual(groupIds(timelineGroups(p)), ['g1']);
});

test('__proto__ ids are safe', () => {
  const p = mini(
    [card('__proto__', '2026-01-01'), card('constructor', '2026-01-02')],
    [{ id: '__proto__', title: 'p', cardIds: ['__proto__', 'constructor'] }],
  );
  const g = timelineGroups(p);
  assert.deepEqual(membersOf(g, '__proto__'), ['__proto__', 'constructor']);
  assert.deepEqual(g.groupsOf.get('constructor'), ['__proto__']);
});

test('removing a group ungroups its notes on a new snapshot', () => {
  const p = fixture();
  const next = structuredClone(p);
  removeGroup(next, 'grp-qa');
  const g = timelineGroups(next);
  assert.deepEqual(groupIds(g), ['grp-dev']);
  assert.ok(['G2', 't1', 't2', 't3'].every((id) => g.ungrouped.includes(id)));
  assert.deepEqual(groupIds(timelineGroups(p)), ['grp-dev', 'grp-qa']);
});

test('updating a group (title, description, members) is reflected on a new snapshot', () => {
  const next = structuredClone(fixture());
  updateGroup(next, 'grp-qa', {
    title: 'Quality',
    description: '',
    cardIds: ['G2', 't1'],
    linkIds: [],
  });
  const g = timelineGroups(next);
  assert.equal(g.groups.find((x) => x.id === 'grp-qa').title, 'Quality');
  assert.deepEqual(membersOf(g, 'grp-qa'), ['t1', 'G2']);
  assert.ok(g.ungrouped.includes('t3'));
});

test('result is cached per snapshot, a new snapshot recomputes, input is not mutated', () => {
  const p = fixture();
  const before = structuredClone(p);
  const first = timelineGroups(p);
  assert.equal(timelineGroups(p), first);
  assert.deepEqual(p, before);
  const next = structuredClone(p);
  assert.notEqual(timelineGroups(next), first);
  assert.deepEqual(timelineGroups(next).groups, first.groups);
});
