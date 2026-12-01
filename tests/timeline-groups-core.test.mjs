import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupStatus, timelineGroups } from '../assets/js/graph/timeline-groups.js';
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
const find = (g, id) => g.groups.find((group) => group.id === id);
const membersOf = (g, id) => find(g, id)?.memberIds;
const groupIds = (g) => g.groups.map((group) => group.id);
const chipOf = (g, id) => g.chips.find((chip) => chip.id === id);
const groupOf = (p, id) => p.extensions[GROUPS].groups.find((g) => g.id === id);

test('fixture is a valid project', () => {
  assert.deepEqual(validate(fixture()).errors, []);
});

test('G1/G4: outermost groups with frame notes are nodes, dated by range then unscheduled', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(groupIds(g), [
    'grp-dev',
    'grp-qa',
    'grp-bedroom',
    'grp-kitchen',
    'grp-solo',
    'grp-undated',
  ]);
  assert.equal(groupIds(g).includes('grp-dev-test'), false);
  assert.equal(groupIds(g).includes('grp-board'), false);
});

test('G2: members are frame notes only (nested included), in Timeline order', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(membersOf(g, 'grp-dev'), ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'G1']);
  assert.deepEqual(membersOf(g, 'grp-qa'), ['t1', 't2', 't3', 'G2']);
  assert.deepEqual(membersOf(g, 'grp-bedroom'), ['v1', 'v2']);
  // Link sources are chips, never members.
  assert.equal(membersOf(g, 'grp-dev').includes('u2'), false);
  assert.equal(membersOf(g, 'grp-bedroom').includes('b1'), false);
});

test('G3: range is derived from member dates, end null when equal, unscheduled has none', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(
    [find(g, 'grp-dev').start, find(g, 'grp-dev').end],
    ['2026-04-01', '2026-05-04'],
  );
  assert.deepEqual(
    [find(g, 'grp-bedroom').start, find(g, 'grp-bedroom').end],
    ['2026-05-12', '2026-05-14'],
  );
  assert.deepEqual([find(g, 'grp-solo').start, find(g, 'grp-solo').end], ['2026-05-25', null]);
  assert.deepEqual([find(g, 'grp-undated').start, find(g, 'grp-undated').end], [null, null]);
  assert.equal(groupIds(g).at(-1), 'grp-undated');
});

test('G3: a member range extends the group end; start never moves later', () => {
  const p = mini(
    [
      card('a', '2026-01-10', {
        'card-atlas:schedule': { start: '2026-01-10', end: '2026-02-01' },
      }),
      card('b', '2026-01-05'),
    ],
    [{ id: 'g1', title: 'one', cardIds: ['a', 'b'] }],
  );
  const g = timelineGroups(p);
  assert.deepEqual([find(g, 'g1').start, find(g, 'g1').end], ['2026-01-05', '2026-02-01']);
});

test('title and description come from the group, empty when missing', () => {
  const g = timelineGroups(fixture());
  assert.equal(find(g, 'grp-dev').title, 'Development');
  assert.equal(find(g, 'grp-dev').description, 'Build and ship the core features.');
  assert.equal(find(g, 'grp-qa').description, '');
});

test('G5: a note linking into a group is a chip; structural notes are neither chip nor member', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(chipOf(g, 'b1'), { id: 'b1', title: '01. Bedroom', groupIds: ['grp-bedroom'] });
  assert.equal(chipOf(g, 'H'), undefined);
  assert.equal(g.groupsOf.has('H'), false);
  assert.equal(g.groupsOf.has('b1'), false);
});

test('G5: one note linking several groups highlights all of them; groups get several chips', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(chipOf(g, 'c1').groupIds, ['grp-bedroom', 'grp-kitchen']);
  const bedroomChips = g.chips.filter((chip) => chip.groupIds.includes('grp-bedroom'));
  assert.deepEqual(bedroomChips.map((chip) => chip.id).sort(), ['b1', 'c1']);
});

test('G5: arrows of a nested group count for its outermost group', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(chipOf(g, 'u1').groupIds, ['grp-dev']);
  assert.deepEqual(chipOf(g, 'u2').groupIds, ['grp-dev']);
});

test('G5: chip order follows the first group, ties by card array order', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(
    g.chips.map((chip) => chip.id),
    ['u1', 'u2', 'b1', 'c1'],
  );
});

test('G5: node-board and missing link sources never become chips', () => {
  const p = fixture();
  groupOf(p, 'grp-qa').links = [
    { id: 'lk-o1', source: 'o1' },
    { id: 'lk-x', source: 'ghost' },
  ];
  const g = timelineGroups(p);
  assert.equal(chipOf(g, 'o1'), undefined);
  assert.equal(chipOf(g, 'ghost'), undefined);
  assert.ok(g.otherIds.includes('grp-qa'));
});

test('G6: groups without a chip are Other', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(g.otherIds, ['grp-qa', 'grp-solo', 'grp-undated']);
});

test('G7/G8: groupsOf follows frames; ungrouped keeps loose, structural and chip notes', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(g.groupsOf.get('m5'), ['grp-dev']);
  assert.equal(g.groupsOf.has('u1'), false);
  assert.deepEqual(new Set(g.ungrouped), new Set(['R', 'H', 'b1', 'c1', 'u1', 'u2']));
  assert.equal(g.ungrouped.includes('o1'), false);
});

test('a note framed by two outermost groups belongs to both', () => {
  const p = fixture();
  groupOf(p, 'grp-qa').cardIds.push('m1');
  assert.deepEqual(timelineGroups(p).groupsOf.get('m1'), ['grp-qa', 'grp-dev']);
});

test('Mind Map branches and a missing groups extension create no groups', () => {
  const p = fixture();
  delete p.extensions[GROUPS];
  const g = timelineGroups(p);
  assert.deepEqual(g.groups, []);
  assert.deepEqual(g.chips, []);
  assert.deepEqual(g.otherIds, []);
  assert.equal(g.groupsOf.size, 0);
  assert.equal(g.ungrouped.length, p.cards.length - 1);
});

test('a group whose notes all sit on a node board is not a node', () => {
  const p = mini(
    [card('a', '2026-01-01', { 'card-atlas:owner': { nodeId: 'z' } }), card('z')],
    [{ id: 'g1', title: 'one', cardIds: ['a'] }],
  );
  assert.deepEqual(timelineGroups(p).groups, []);
});

test('a parentId naming no group counts as outermost', () => {
  const p = mini(
    [card('a', '2026-01-01')],
    [{ id: 'g1', title: 'one', parentId: 'missing', cardIds: ['a'] }],
  );
  assert.deepEqual(groupIds(timelineGroups(p)), ['g1']);
});

test('parent cycles do not hang', () => {
  const p = mini(
    [card('a', '2026-01-01'), card('b', '2026-01-02')],
    [
      { id: 'g1', title: 'one', parentId: 'g2', cardIds: ['a'] },
      { id: 'g2', title: 'two', parentId: 'g1', cardIds: ['b'] },
    ],
  );
  assert.deepEqual(timelineGroups(p).groups, []);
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

test('removing a group drops its node and chip on a new snapshot', () => {
  const p = fixture();
  const next = structuredClone(p);
  removeGroup(next, 'grp-bedroom');
  const g = timelineGroups(next);
  assert.equal(groupIds(g).includes('grp-bedroom'), false);
  assert.equal(chipOf(g, 'b1'), undefined);
  assert.deepEqual(chipOf(g, 'c1').groupIds, ['grp-kitchen']);
  assert.ok(['v1', 'v2'].every((id) => g.ungrouped.includes(id)));
  assert.ok(groupIds(timelineGroups(p)).includes('grp-bedroom'));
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
  assert.equal(find(g, 'grp-qa').title, 'Quality');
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

test('groupStatus: any in progress wins, all done is done, everything else is new', () => {
  assert.equal(groupStatus(['new', 'in-progress', 'done']), 'in-progress');
  assert.equal(groupStatus(['done', 'done']), 'done');
  assert.equal(groupStatus(['done', 'new']), 'new');
  assert.equal(groupStatus(['blocked', 'done']), 'new');
  assert.equal(groupStatus(['cancelled']), 'new');
  assert.equal(groupStatus([]), 'new');
});

const relation = (source, target) => ({
  id: source + '-' + target,
  source,
  target,
  label: '',
  description: '',
  type: 'default',
});
/** At Home -> 01. Bedroom / 02. Kitchen, each linking its vocabulary group; one free note. */
const homeProject = () => ({
  cards: [
    card('H'),
    card('b1'),
    card('c1'),
    card('v1', '2026-05-12'),
    card('v2', '2026-05-14'),
    card('k1', '2026-05-20'),
    card('x', '2026-05-30'),
    card('y'),
  ],
  relations: [relation('H', 'b1'), relation('H', 'c1')],
  extensions: {
    [GROUPS]: {
      groups: [
        {
          id: 'g-bed',
          title: 'Bedroom Vocabulary',
          cardIds: ['v1', 'v2'],
          links: [{ id: 'l-b', source: 'b1' }],
        },
        {
          id: 'g-kit',
          title: 'Kitchen Vocabulary',
          cardIds: ['k1'],
          links: [{ id: 'l-c', source: 'c1' }],
        },
      ],
    },
  },
});

test('loose: notes outside every group that do not frame a group are loose, in Timeline order', () => {
  const g = timelineGroups(homeProject());
  assert.deepEqual(g.looseIds, ['x', 'y']);
  assert.deepEqual(new Set(g.ungrouped), new Set(['H', 'b1', 'c1', 'x', 'y']));
});

test('loose: chips and the notes above them are structural, never loose', () => {
  const g = timelineGroups(homeProject());
  for (const id of ['H', 'b1', 'c1']) assert.equal(g.looseIds.includes(id), false, id);
});

test('loose: user scenario, after ungrouping the vocabulary its notes show and the outline stays hidden', () => {
  const next = structuredClone(homeProject());
  removeGroup(next, 'g-bed');
  const g = timelineGroups(next);
  assert.deepEqual(groupIds(g), ['g-kit']);
  assert.deepEqual(g.looseIds, ['v1', 'v2', 'x', 'y']);
  // At Home sits above the Kitchen chip; 01. Bedroom is its child and stays hidden with it.
  assert.equal(g.looseIds.includes('H'), false);
  assert.equal(g.looseIds.includes('b1'), false);
  assert.equal(chipOf(g, 'b1'), undefined);
});

test('loose: only direct children of an outline note are hidden, deeper notes are ordinary notes', () => {
  const next = structuredClone(homeProject());
  next.relations.push(relation('b1', 'v1'));
  removeGroup(next, 'g-bed');
  const g = timelineGroups(next);
  assert.ok(g.looseIds.includes('v1'));
  assert.equal(g.looseIds.includes('b1'), false);
});

test('loose: a chain of relations reaches the chip from any depth', () => {
  const p = homeProject();
  p.cards.push(card('top'));
  p.relations.push(relation('top', 'H'));
  const g = timelineGroups(p);
  assert.equal(g.looseIds.includes('top'), false);
  assert.equal(g.looseIds.includes('H'), false);
});

test('loose: relation direction matters, a note below a chip is not an ancestor', () => {
  const p = homeProject();
  p.cards.push(card('leaf', '2026-06-01'));
  p.relations.push(relation('b1', 'leaf'));
  const g = timelineGroups(p);
  assert.ok(g.looseIds.includes('leaf'));
});

test('loose: without chips every ungrouped note is loose', () => {
  const p = homeProject();
  for (const group of p.extensions[GROUPS].groups) delete group.links;
  const g = timelineGroups(p);
  assert.deepEqual(new Set(g.looseIds), new Set(g.ungrouped));
});

test('loose: node-board notes and grouped notes are never loose; the fixture has none', () => {
  const g = timelineGroups(fixture());
  assert.deepEqual(g.looseIds, []);
  assert.equal(g.looseIds.includes('o1'), false);
  const loose = timelineGroups(homeProject()).looseIds;
  assert.equal(loose.includes('v1'), false);
});

test('loose: relations to notes on a node board do not make a note structural', () => {
  const p = homeProject();
  p.cards.push(card('ow', '2026-06-02', { 'card-atlas:owner': { nodeId: 'x' } }));
  p.relations.push(relation('x', 'ow'));
  assert.ok(timelineGroups(p).looseIds.includes('x'));
});
