import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, serialize, stage } from '../assets/js/json/validator.js';
import { ProjectStore, newCard } from '../assets/js/store/project-store.js';
import {
  BUILTIN_STATUSES,
  STATUS,
  STATUSES,
  STATUS_COLORS,
  STATUS_LIMITS,
  cardStatus,
  isBuiltinStatus,
  resetUnknownStatuses,
  setStatus,
  statusDefinitions,
  statusSet,
  unknownStatusCount,
} from '../assets/js/graph/card-status.js';
import { GROUPS, setGroupStatus } from '../assets/js/graph/card-groups.js';

const items = (...extra) => [
  { id: 'new', color: 'blue' },
  { id: 'done', label: 'Shipped', color: 'green' },
  ...extra,
];
const project = (list, cardStatusValue) => {
  const p = blank();
  p.cards = [newCard({ x: 0, y: 0 })];
  if (list) p.extensions = { [STATUSES]: { items: list } };
  if (cardStatusValue) p.cards[0].extensions = { [STATUS]: { value: cardStatusValue } };
  return p;
};
const codes = (p) => stage(serialize(p)).errors.map((e) => e.code);

test('built-in list: new blue, in-progress amber, done green, blocked red, cancelled slate', () => {
  assert.deepEqual(
    BUILTIN_STATUSES.map((s) => [s.id, s.color]),
    [
      ['new', 'blue'],
      ['in-progress', 'amber'],
      ['done', 'green'],
      ['blocked', 'red'],
      ['cancelled', 'slate'],
    ],
  );
  assert.ok(isBuiltinStatus('done') && !isBuiltinStatus('review'));
  assert.deepEqual(statusDefinitions(blank()), BUILTIN_STATUSES);
});

test('a valid custom list and a card using it round trip byte-stable', () => {
  const p = project(items({ id: 'review', label: 'Review', color: 'violet' }), 'review');
  const first = serialize(p);
  const staged = stage(first);
  assert.deepEqual(staged.errors, []);
  assert.equal(cardStatus(staged.project.cards[0]), 'review');
  assert.equal(serialize(staged.project), first);
});

test('old files without the extension still validate; unknown ids are rejected', () => {
  assert.deepEqual(codes(project(null, 'blocked')), []);
  assert.deepEqual(codes(project(null, 'review')), ['statusUnknown']);
  assert.deepEqual(codes(project(items(), 'blocked')), ['statusUnknown']);
});

test('issue codes carry the unknown id and the group path', () => {
  const p = project(items());
  p.extensions[GROUPS] = {
    groups: [{ id: 'g1', title: 'G', cardIds: [p.cards[0].id], status: 'review' }],
  };
  const [issue] = stage(serialize(p)).errors;
  assert.equal(issue.code, 'statusUnknown');
  assert.deepEqual(issue.params, { id: 'review' });
  assert.match(issue.path, /groups\[0\]\.status$/);
});

test('list rules: default required, labels, duplicates, limits, colors', () => {
  assert.deepEqual(codes(project([{ id: 'done', color: 'green' }])), ['statusDefaultMissing']);
  assert.deepEqual(codes(project(items({ id: 'review', color: 'violet' }))), [
    'statusLabelMissing',
  ]);
  assert.deepEqual(codes(project(items({ id: 'done', color: 'red' }))), ['duplicateId']);
  assert.notDeepEqual(codes(project(items({ id: 'x', label: ' ', color: 'red' }))), []);
  assert.notDeepEqual(codes(project(items({ id: 'x', label: 'X', color: 'pink2' }))), []);
  assert.notDeepEqual(codes(project(items({ id: 'Bad_Id', label: 'X', color: 'red' }))), []);
  assert.notDeepEqual(codes(project(items({ id: 'x', label: 'X', color: 'red', extra: 1 }))), []);
  assert.notDeepEqual(codes(project([])), []);
  const label = 'x'.repeat(STATUS_LIMITS.label);
  assert.deepEqual(codes(project(items({ id: 'x', label, color: 'red' }))), []);
  assert.notDeepEqual(codes(project(items({ id: 'x', label: label + 'x', color: 'red' }))), []);
  const many = Array.from({ length: STATUS_LIMITS.count - 1 }, (_, i) => ({
    id: 's' + i,
    label: 'S' + i,
    color: STATUS_COLORS[i % STATUS_COLORS.length],
  }));
  assert.deepEqual(codes(project([{ id: 'new', color: 'blue' }, ...many])), []);
  assert.notDeepEqual(
    codes(
      project([{ id: 'new', color: 'blue' }, ...many, { id: 'last', label: 'L', color: 'red' }]),
    ),
    [],
  );
});

test('setStatus and setGroupStatus validate against the project list', () => {
  const p = project(items({ id: 'review', label: 'Review', color: 'violet' }));
  assert.equal(setStatus(p.cards[0], 'review', p), true);
  assert.equal(cardStatus(p.cards[0]), 'review');
  assert.throws(() => setStatus(p.cards[0], 'blocked', p), /statusInvalid/);
  assert.throws(() => setStatus(p.cards[0], 'review'), /statusInvalid/);
  assert.equal(setStatus(p.cards[0], 'blocked'), true);
  p.extensions[GROUPS] = { groups: [{ id: 'g1', title: 'G', cardIds: [] }] };
  assert.equal(setGroupStatus(p, 'g1', 'review'), true);
  assert.throws(() => setGroupStatus(p, 'g1', 'blocked'), /statusInvalid/);
});

test('statusSet is cached per snapshot and statusDefinitions returns copies', () => {
  const p = project(items());
  const set = statusSet(p);
  assert.equal(statusSet(p), set);
  assert.equal(set.byId.get('done').label, 'Shipped');
  statusDefinitions(p)[0].color = 'red';
  assert.equal(p.extensions[STATUSES].items[0].color, 'blue');
  assert.ok(statusSet(blank()).byId.has('cancelled'));
});

test('unknown statuses are counted and reset to the default', () => {
  const p = project(items(), 'blocked');
  assert.equal(unknownStatusCount(p, p.cards), 1);
  const store = new ProjectStore();
  store.replace(project(items()));
  const target = project(items());
  target.cards = [newCard({ x: 0, y: 0 }), newCard({ x: 9, y: 0 })];
  target.cards[0].extensions = { [STATUS]: { value: 'blocked' } };
  target.cards[1].extensions = { [STATUS]: { value: 'done' } };
  const ids = target.cards.map((c) => c.id);
  assert.equal(resetUnknownStatuses(target, ids), 1);
  assert.equal(cardStatus(target.cards[0]), null);
  assert.equal(cardStatus(target.cards[1]), 'done');
  assert.equal(unknownStatusCount(target, target.cards), 0);
});
