import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GROUPS,
  cleanupGroups,
  groupBackground,
  groupManualStatus,
  removeGroup,
  setGroupBackground,
  setGroupStatus,
  updateGroup,
} from '../assets/js/graph/card-groups.js';
import {
  currentGroupQuickBackground,
  groupQuickBackgroundValue,
} from '../assets/js/graph/card-quick-color.js';
import { timelineGroups } from '../assets/js/graph/timeline-groups.js';

const card = (id, start) => ({
  id,
  title: id,
  extensions: start ? { 'card-atlas:schedule': { start } } : {},
});
const project = () => ({
  cards: [card('a', '2026-01-01'), card('b', '2026-01-02')],
  relations: [],
  extensions: { [GROUPS]: { groups: [{ id: 'g', title: 'G', cardIds: ['a', 'b'] }] } },
});
const group = (p) => p.extensions[GROUPS].groups[0];

test('setGroupStatus stores, clears and reports changes', () => {
  const p = project();
  assert.equal(groupManualStatus(group(p)), null);
  assert.equal(setGroupStatus(p, 'g', 'new'), true);
  assert.equal(groupManualStatus(group(p)), 'new');
  assert.equal(setGroupStatus(p, 'g', 'new'), false);
  assert.equal(setGroupStatus(p, 'g', null), true);
  assert.equal('status' in group(p), false);
  assert.equal(setGroupStatus(p, 'g', null), false);
});

test('setGroupStatus rejects invalid values and unknown groups', () => {
  const p = project();
  assert.throws(() => setGroupStatus(p, 'g', 'bogus'), /statusInvalid/);
  assert.throws(() => setGroupStatus(p, 'x', 'done'), /groupLinkMissing/);
});

test('setGroupBackground uppercases, clears and validates', () => {
  const p = project();
  assert.equal(setGroupBackground(p, 'g', '#e3efe8'), true);
  assert.equal(groupBackground(group(p)), '#E3EFE8');
  assert.equal(setGroupBackground(p, 'g', '#E3EFE8'), false);
  assert.equal(setGroupBackground(p, 'g', null), true);
  assert.equal('style' in group(p), false);
  assert.throws(() => setGroupBackground(p, 'g', 'red'), /quickColorInvalid/);
  assert.throws(() => setGroupBackground(p, 'x', '#FFFFFF'), /groupLinkMissing/);
});

test('group swatch helpers map ids and current value', () => {
  assert.equal(groupQuickBackgroundValue('default'), null);
  assert.equal(groupQuickBackgroundValue('sage'), '#E3EFE8');
  assert.equal(groupQuickBackgroundValue('#abcdef'), '#ABCDEF');
  assert.equal(groupQuickBackgroundValue('nope'), null);
  assert.equal(currentGroupQuickBackground({}), 'default');
  assert.equal(currentGroupQuickBackground({ style: { backgroundColor: '#e3efe8' } }), 'sage');
  assert.equal(currentGroupQuickBackground({ style: { backgroundColor: '#123456' } }), null);
});

test('timelineGroups exposes manual status and stored background', () => {
  const p = project();
  assert.deepEqual(
    [timelineGroups(p).groups[0].status, timelineGroups(p).groups[0].background],
    [null, null],
  );
  const q = project();
  setGroupStatus(q, 'g', 'done');
  setGroupBackground(q, 'g', '#F1EAFA');
  const node = timelineGroups(q).groups[0];
  assert.equal(node.status, 'done');
  assert.equal(node.background, '#F1EAFA');
  assert.equal(timelineGroups(q), timelineGroups(q));
});

test('updateGroup, cleanupGroups and removeGroup keep status and style', () => {
  const p = project();
  setGroupStatus(p, 'g', 'blocked');
  setGroupBackground(p, 'g', '#F4E4EF');
  updateGroup(p, 'g', { title: 'T', cardIds: ['a', 'b'], linkIds: [] });
  cleanupGroups(p);
  assert.equal(group(p).status, 'blocked');
  assert.deepEqual(group(p).style, { backgroundColor: '#F4E4EF' });
  const snapshot = structuredClone(group(p));
  const sub = { id: 's', title: 'S', cardIds: [], parentId: 'g' };
  p.extensions[GROUPS].groups.push(sub);
  removeGroup(p, 's');
  assert.deepEqual(group(p), snapshot);
});
