import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { timelineGroups } from '../assets/js/graph/timeline-groups.js';
import { validate } from '../assets/js/json/validator.js';

const fixture = () =>
  JSON.parse(readFileSync(new URL('./fixtures/timeline-groups.json', import.meta.url), 'utf8'));
const branch = (id, source, target) => ({
  id,
  source,
  target,
  extensions: { 'card-atlas:mind-map': { kind: 'branch' } },
});
const card = (id, start, extensions = {}) => ({
  id,
  title: id,
  extensions: { ...(start ? { 'card-atlas:schedule': { start } } : {}), ...extensions },
});
const mini = (cards, relations, rootId) => ({
  cards,
  relations,
  extensions: { 'card-atlas:mind-map': rootId ? { rootId } : {} },
});
const membersOf = (g, id) => g.groups.find((group) => group.id === id)?.memberIds;
const groupIds = (g) => g.groups.map((group) => group.id);

test('fixture is a valid project', () => {
  assert.deepEqual(validate(fixture()).errors, []);
});

test('spec example: groups, members in Timeline order, root excluded, reference and owners ignored', () => {
  const g = timelineGroups(fixture());
  assert.equal(g.rootId, 'R');
  assert.deepEqual(groupIds(g), ['G1', 'G2']);
  assert.equal(g.groups[0].title, 'Software Modeling — UML · BPMN · C4');
  assert.deepEqual(membersOf(g, 'G1'), ['m1', 'm2', 'm3', 'm4', 'm5', 'm6']);
  assert.deepEqual(membersOf(g, 'G2'), ['t1', 't2', 't3']);
  assert.deepEqual(g.ungrouped, ['u1', 'u2']);
  assert.deepEqual(g.groupsOf.get('t2'), ['G2']);
  for (const id of ['R', 'G1', 'G2', 'o1', 'u1']) assert.equal(g.groupsOf.has(id), false, id);
  assert.ok(!g.ungrouped.includes('o1') && !g.ungrouped.includes('G1'));
});

test('owner cards never become members or groups', () => {
  const p = fixture();
  p.relations.push(branch('r-own', 'u2', 'o1'));
  const g = timelineGroups(p);
  assert.equal(groupIds(g).includes('u2'), false);
  assert.equal(g.groupsOf.has('o1'), false);
});

test('nested group node is a member of its parent and has its own group', () => {
  const p = mini(
    [card('R'), card('A', '2026-01-02'), card('B', '2026-01-01'), card('C', '2026-01-03')],
    [branch('1', 'R', 'A'), branch('2', 'A', 'B'), branch('3', 'B', 'C')],
    'R',
  );
  const g = timelineGroups(p);
  assert.deepEqual(membersOf(g, 'A'), ['B']);
  assert.deepEqual(membersOf(g, 'B'), ['C']);
  assert.deepEqual(g.groupsOf.get('B'), ['A']);
  assert.deepEqual(g.groupsOf.get('C'), ['B']);
  assert.deepEqual(g.ungrouped, []);
  // Group A's first member B (01-01) precedes group B's first member C (01-03).
  assert.deepEqual(groupIds(g), ['A', 'B']);
});

test('a parent without Timeline children is not a group', () => {
  const g = timelineGroups(mini([card('R'), card('A')], [], 'R'));
  assert.deepEqual(g.groups, []);
  assert.deepEqual(g.ungrouped, ['A']);
});

test('deleting a group node leaves its children ungrouped', () => {
  const p = fixture();
  p.cards = p.cards.filter((c) => c.id !== 'G2');
  p.relations = p.relations.filter((r) => r.source !== 'G2' && r.target !== 'G2');
  const g = timelineGroups(p);
  assert.deepEqual(groupIds(g), ['G1']);
  assert.deepEqual(g.ungrouped, ['t1', 'u1', 't2', 'u2', 't3']);
});

test('rename, moving a child and add/remove branch update the groups', () => {
  const p = fixture();
  p.cards.find((c) => c.id === 'G2').title = 'QA';
  p.relations.find((r) => r.target === 't3').source = 'G1';
  p.relations.push(branch('r-u1', 'G2', 'u1'));
  let g = timelineGroups(p);
  assert.equal(g.groups.find((x) => x.id === 'G2').title, 'QA');
  assert.deepEqual(membersOf(g, 'G2'), ['t1', 'u1', 't2']);
  assert.ok(membersOf(g, 'G1').includes('t3'));
  assert.deepEqual(g.ungrouped, ['u2']);
  const removed = structuredClone(p);
  removed.relations = removed.relations.filter((r) => r.id !== 'r-u1');
  g = timelineGroups(removed);
  assert.deepEqual(g.ungrouped, ['u1', 'u2']);
});

test('date change only reorders members and groups', () => {
  const p = fixture();
  p.cards.find((c) => c.id === 'm1').extensions['card-atlas:schedule'].start = '2026-06-01';
  const g = timelineGroups(p);
  assert.deepEqual(membersOf(g, 'G1'), ['m2', 'm3', 'm4', 'm5', 'm6', 'm1']);
  assert.deepEqual(groupIds(g), ['G2', 'G1']);
  assert.deepEqual(g.ungrouped, ['u1', 'u2']);
});

test('unscheduled members sort after scheduled ones', () => {
  const p = mini(
    [card('R'), card('G'), card('a'), card('b', '2026-01-01')],
    [branch('1', 'G', 'a'), branch('2', 'G', 'b')],
    'R',
  );
  assert.deepEqual(membersOf(timelineGroups(p), 'G'), ['b', 'a']);
});

test('multi-parent (invalid) card is a member of each parent', () => {
  const p = mini(
    [card('R'), card('P1', '2026-01-01'), card('P2', '2026-01-02'), card('x', '2026-01-03')],
    [branch('1', 'P1', 'x'), branch('2', 'P2', 'x')],
    'R',
  );
  const g = timelineGroups(p);
  assert.deepEqual(g.groupsOf.get('x'), ['P1', 'P2']);
  assert.deepEqual(g.ungrouped, []);
});

test('without a Mind root every parent is a group, including the former root', () => {
  const p = mini(
    [card('R'), card('A', '2026-01-01'), card('B', '2026-01-02')],
    [branch('1', 'R', 'A'), branch('2', 'A', 'B')],
    null,
  );
  const g = timelineGroups(p);
  assert.equal(g.rootId, null);
  assert.deepEqual(membersOf(g, 'R'), ['A']);
  assert.deepEqual(membersOf(g, 'A'), ['B']);
});

test('a root id pointing to a missing card is treated as no root', () => {
  const p = mini([card('A'), card('B')], [branch('1', 'A', 'B')], 'gone');
  const g = timelineGroups(p);
  assert.equal(g.rootId, null);
  assert.deepEqual(membersOf(g, 'A'), ['B']);
});

test('reference relations alone create no groups', () => {
  const p = mini([card('R'), card('A'), card('B')], [{ id: '1', source: 'A', target: 'B' }], 'R');
  const g = timelineGroups(p);
  assert.deepEqual(g.groups, []);
  assert.deepEqual(g.ungrouped, ['A', 'B']);
});

test('__proto__ ids are safe', () => {
  const p = mini(
    [card('R'), card('__proto__', '2026-01-01'), card('constructor', '2026-01-02')],
    [branch('1', '__proto__', 'constructor')],
    'R',
  );
  const g = timelineGroups(p);
  assert.deepEqual(membersOf(g, '__proto__'), ['constructor']);
  assert.deepEqual(g.groupsOf.get('constructor'), ['__proto__']);
});

test('result is cached per snapshot, a new snapshot recomputes, input is not mutated', () => {
  const p = fixture();
  const before = JSON.stringify(p);
  const first = timelineGroups(p);
  assert.equal(timelineGroups(p), first);
  assert.equal(JSON.stringify(p), before);
  const next = structuredClone(p);
  assert.notEqual(timelineGroups(next), first);
  assert.deepEqual(timelineGroups(next).groups, first.groups);
});
