import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectionFile } from '../assets/js/json/selection-export.js';
import {
  nodeFile,
  stageNode,
  excludedProjectNamespaces,
  addNodeProject,
  updateNodeProject,
  mergeNode,
  nodeStatusResetCount,
} from '../assets/js/json/node-transfer.js';
import { stage } from '../assets/js/json/validator.js';
import { STATUS, STATUSES, BUILTIN_STATUSES, cardStatus } from '../assets/js/graph/card-status.js';

const base = () =>
  stage(readFileSync(new URL('./fixtures/timeline-project.json', import.meta.url), 'utf8')).project;
const custom = () => {
  const p = base();
  p.extensions[STATUSES] = {
    items: [...BUILTIN_STATUSES, { id: 'review', label: 'Review', color: 'violet' }],
  };
  p.cards[0].extensions = { ...p.cards[0].extensions, [STATUS]: { value: 'review' } };
  return p;
};

test('selection export carries the status list and validates alone', () => {
  const p = custom();
  const result = selectionFile(p, [p.cards[0].id]);
  assert.deepEqual(result.excludedNamespaces, []);
  const staged = stage(result.text);
  assert.deepEqual(staged.errors, []);
  assert.deepEqual(staged.project.extensions[STATUSES], p.extensions[STATUSES]);
  assert.equal(cardStatus(staged.project.cards[0]), 'review');
});

test('node file carries the status list without an acknowledge prompt', () => {
  const p = custom();
  assert.ok(!excludedProjectNamespaces(p).includes(STATUSES));
  const staged = stageNode(nodeFile(p, p.cards[0]));
  assert.deepEqual(staged.project.extensions[STATUSES], p.extensions[STATUSES]);
  assert.equal(cardStatus(staged.project.cards[0]), 'review');
});

test('adding a node into a project without the status resets it to new', () => {
  const source = stageNode(nodeFile(custom(), custom().cards[0])).project;
  const target = base();
  assert.equal(nodeStatusResetCount(target, source), 1);
  const next = addNodeProject(target, source, 'added', 'note', { x: 0, y: 0 });
  assert.equal(cardStatus(next.cards.find((c) => c.id === 'added')), null);
  const same = custom();
  assert.equal(nodeStatusResetCount(same, source), 0);
  const kept = addNodeProject(same, source, 'added', 'note', { x: 0, y: 0 });
  assert.equal(cardStatus(kept.cards.find((c) => c.id === 'added')), 'review');
});

test('updating a node from a file with an unknown status resets it to new', () => {
  const source = stageNode(nodeFile(custom(), custom().cards[0])).project;
  const target = base();
  const current = target.cards[1];
  delete current.extensions[STATUS];
  const { card } = mergeNode(current, source.cards[0], {});
  const next = updateNodeProject(target, current.id, card, source, 'note', false);
  assert.equal(cardStatus(next.cards.find((c) => c.id === current.id)), null);
});
