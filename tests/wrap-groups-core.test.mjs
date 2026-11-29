import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cardGroups,
  groupIssues,
  newGroupParent,
  wrapGroups,
  wrapGroupsPlan,
} from '../assets/js/graph/card-groups.js';
import { scopeIssues } from '../assets/js/graph/card-scope.js';
import { validate } from '../assets/js/json/validator.js';

const GROUPS = 'card-atlas:groups';
const OWNER = 'card-atlas:owner';
const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const card = (id, x) => ({ id, title: id, content: '', position: { x, y: 0 } });
const project = (groups, cards = IDS.map((id, index) => card(id, index * 300))) => ({
  version: '1.0',
  metadata: { title: 'Wrap' },
  cards,
  relations: [],
  extensions: { [GROUPS]: { groups } },
});
const find = (p, id) => cardGroups(p).find((g) => g.id === id);
const wrap = (p, ids) => wrapGroups(p, ids, { id: 'w', title: 'Wrapper' });

// Two flat top-level groups, each with an arrow and a description, plus loose notes e and f.
const twoTop = () =>
  project([
    {
      id: 'g1',
      title: 'One',
      description: 'first',
      cardIds: ['a', 'b'],
      links: [{ id: 'l1', source: 'e' }],
    },
    { id: 'g2', title: 'Two', description: 'second', cardIds: ['c'] },
  ]);

// P holds note a directly and two subgroups; one deeper level under s1.
const insideParent = () =>
  project([
    { id: 'p', title: 'P', cardIds: ['a', 'd'] },
    { id: 's1', title: 'S1', cardIds: ['b'], parentId: 'p' },
    { id: 's2', title: 'S2', cardIds: ['c'], parentId: 'p' },
  ]);

test('two top-level groups and a loose note wrap at the top level', () => {
  const p = twoTop();
  assert.deepEqual(wrapGroupsPlan(p, ['a', 'b', 'c', 'e']), {
    parentId: null,
    groupIds: ['g1', 'g2'],
    cardIds: ['e'],
  });
  wrap(p, ['a', 'b', 'c', 'e']);
  assert.deepEqual(validate(p).errors, []);
  assert.deepEqual(groupIssues(p), []);
  assert.deepEqual(find(p, 'w'), { id: 'w', title: 'Wrapper', cardIds: ['e'] });
  assert.equal(find(p, 'g1').parentId, 'w');
  assert.equal(find(p, 'g2').parentId, 'w');
  assert.equal(find(p, 'g1').description, 'first');
  assert.deepEqual(find(p, 'g1').links, [{ id: 'l1', source: 'e' }]);
  assert.equal(cardGroups(p).at(-1).id, 'w');
});

test('wrapping inside a parent moves loose notes out of it and keeps it non-empty', () => {
  const p = insideParent();
  assert.deepEqual(wrapGroupsPlan(p, ['a', 'b', 'c']), {
    parentId: 'p',
    groupIds: ['s1', 's2'],
    cardIds: ['a'],
  });
  wrap(p, ['a', 'b', 'c']);
  assert.equal(find(p, 'w').parentId, 'p');
  assert.deepEqual(find(p, 'w').cardIds, ['a']);
  assert.deepEqual(find(p, 'p').cardIds, ['d']);
  assert.equal(find(p, 's1').parentId, 'w');
  assert.deepEqual(validate(p).errors, []);
  assert.deepEqual(groupIssues(p), []);
});

test('a whole single group, flat or nested, is wrapped', () => {
  const flat = twoTop();
  assert.deepEqual(wrapGroupsPlan(flat, ['a', 'b']), {
    parentId: null,
    groupIds: ['g1'],
    cardIds: [],
  });
  const nested = insideParent();
  assert.deepEqual(wrapGroupsPlan(nested, ['b']), { parentId: 'p', groupIds: ['s1'], cardIds: [] });
  wrap(nested, ['b']);
  assert.deepEqual(groupIssues(nested), []);
});

test('a partial group, mixed levels and different parents report an issue key', () => {
  assert.deepEqual(wrapGroupsPlan(twoTop(), ['a', 'c']), { issue: 'groupWrapPartial' });
  const nested = insideParent();
  assert.deepEqual(wrapGroupsPlan(nested, ['b', 'e']), { issue: 'groupWrapLevel' });
  const other = project([
    { id: 'p', title: 'P', cardIds: ['a', 'd'] },
    { id: 's1', title: 'S1', cardIds: ['b'], parentId: 'p' },
    { id: 'g2', title: 'G2', cardIds: ['c'] },
  ]);
  assert.deepEqual(wrapGroupsPlan(other, ['b', 'c']), { issue: 'groupWrapLevel' });
});

test('wrapping that would nest deeper than three levels is refused', () => {
  const three = project([
    { id: 'g1', title: '1', cardIds: ['a'] },
    { id: 'g2', title: '2', cardIds: ['b'], parentId: 'g1' },
    { id: 'g3', title: '3', cardIds: ['c'], parentId: 'g2' },
  ]);
  assert.deepEqual(wrapGroupsPlan(three, ['a', 'b', 'c']), { issue: 'groupWrapTooDeep' });
  const twoLevels = project([
    { id: 'p', title: 'P', cardIds: ['a', 'd'] },
    { id: 's', title: 'S', cardIds: ['b'], parentId: 'p' },
    { id: 't', title: 'T', cardIds: ['c'], parentId: 's' },
  ]);
  assert.deepEqual(wrapGroupsPlan(twoLevels, ['b', 'c']), { issue: 'groupWrapTooDeep' });
});

test('nothing grouped, no groups or only loose notes give no plan', () => {
  assert.equal(wrapGroupsPlan(twoTop(), ['e', 'f']), null);
  assert.equal(wrapGroupsPlan(twoTop(), []), null);
  const bare = { ...twoTop(), extensions: undefined };
  assert.equal(wrapGroupsPlan(bare, ['a', 'b']), null);
});

test('wrapGroups throws the issue key or groupWrapNone and leaves the project untouched', () => {
  const p = twoTop();
  const before = structuredClone(p);
  assert.throws(() => wrap(p, ['a', 'c']), { message: 'groupWrapPartial' });
  assert.throws(() => wrap(p, ['e', 'f']), { message: 'groupWrapNone' });
  assert.deepEqual(p, before);
});

test('node-board scoped groups wrap and stay scope-clean', () => {
  const owned = (id, x, nodeId) => ({
    ...card(id, x),
    ...(nodeId ? { extensions: { [OWNER]: { nodeId } } } : {}),
  });
  const p = project(
    [
      { id: 'g1', title: 'One', cardIds: ['a'] },
      { id: 'g2', title: 'Two', cardIds: ['b'] },
      { id: 'top', title: 'Top', cardIds: ['n'] },
    ],
    [owned('n', 0), owned('a', 300, 'n'), owned('b', 600, 'n'), owned('e', 900, 'n')],
  );
  assert.deepEqual(scopeIssues(p, { timeline: true }), []);
  wrap(p, ['a', 'b', 'e']);
  assert.deepEqual(find(p, 'w').cardIds, ['e']);
  assert.deepEqual(groupIssues(p), []);
  assert.deepEqual(scopeIssues(p, { timeline: true }), []);
});

test('newGroupParent still decides where a plain new group goes', () => {
  const p = insideParent();
  assert.deepEqual(newGroupParent(p, ['e', 'f']), { parentId: null });
  assert.deepEqual(newGroupParent(p, ['a']), { parentId: 'p' });
  assert.deepEqual(newGroupParent(p, ['a', 'e']), { issue: 'groupAlreadyAssigned' });
});
