import test from 'node:test';
import assert from 'node:assert/strict';
import { STATUS_VALUES } from '../assets/js/graph/card-status.js';
import { serialize, stage, validate } from '../assets/js/json/validator.js';
import { selectionFile } from '../assets/js/json/selection-export.js';

const GROUPS = 'card-atlas:groups';
const card = (id, x) => ({ id, title: id, content: '', position: { x, y: 0 } });
const project = (group) => ({
  version: '1.0',
  metadata: { title: 'Groups' },
  cards: [card('a', 0), card('b', 300)],
  relations: [],
  extensions: {
    [GROUPS]: { groups: [{ id: 'g1', title: 'Group', cardIds: ['a', 'b'], ...group }] },
  },
});
const groupOf = (p) => p.extensions[GROUPS].groups[0];

test('a group accepts every status value and a hex background', () => {
  for (const status of STATUS_VALUES)
    assert.deepEqual(validate(project({ status })).errors, [], status);
  assert.deepEqual(validate(project({ style: { backgroundColor: '#A1B2C3' } })).errors, []);
});

test('invalid group status and style are rejected with the group path', () => {
  const bad = [
    [{ status: 'auto' }, 'status'],
    [{ status: '' }, 'status'],
    [{ style: {} }, 'style'],
    [{ style: { backgroundColor: 'red' } }, 'style.backgroundColor'],
    [{ style: { backgroundColor: '#abc' } }, 'style.backgroundColor'],
    [{ style: { backgroundColor: '#FFFFFF', textColor: '#000000' } }, 'style.textColor'],
  ];
  for (const [group, field] of bad) {
    const { errors } = validate(project(group));
    assert.ok(
      errors.some((e) => e.path.startsWith(`extensions.${GROUPS}.groups[0].${field}`)),
      JSON.stringify(group) + ' -> ' + JSON.stringify(errors),
    );
  }
});

test('status and style survive stage, export and selection export', () => {
  const group = { status: 'blocked', style: { backgroundColor: '#FFF2B0' } };
  const staged = stage(JSON.stringify(project(group)));
  assert.deepEqual(staged.errors, []);
  const exported = stage(serialize(staged.project));
  assert.deepEqual(exported.errors, []);
  assert.equal(groupOf(exported.project).status, 'blocked');
  assert.deepEqual(groupOf(exported.project).style, { backgroundColor: '#FFF2B0' });
  const selected = stage(selectionFile(staged.project, ['a', 'b']).text);
  assert.deepEqual(selected.errors, []);
  assert.equal(groupOf(selected.project).status, 'blocked');
  assert.deepEqual(groupOf(selected.project).style, { backgroundColor: '#FFF2B0' });
});
