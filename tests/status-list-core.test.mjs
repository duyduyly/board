import test from 'node:test';
import assert from 'node:assert/strict';
import { blank } from '../assets/js/json/validator.js';
import { ProjectStore, newCard } from '../assets/js/store/project-store.js';
import {
  BUILTIN_STATUSES,
  STATUS,
  STATUSES,
  STATUS_LIMITS,
  effectiveStatus,
  setStatus,
} from '../assets/js/graph/card-status.js';
import { GROUPS } from '../assets/js/graph/card-groups.js';
import {
  addStatus,
  applyStatusList,
  deleteStatus,
  moveStatus,
  recolorStatus,
  renameStatus,
  statusDraft,
  statusDraftChanged,
  statusDraftIssues,
  statusUsage,
} from '../assets/js/graph/status-list.js';

const NAMES = {
  new: 'New',
  'in-progress': 'In progress',
  done: 'Done',
  blocked: 'Blocked',
  cancelled: 'Cancelled',
};
const labels = { builtinLabel: (id) => NAMES[id] ?? id };

/** Project with 4 notes (new via missing key, in-progress, done, done) and a manual group on done. */
function fixture() {
  const p = blank();
  p.cards = [0, 1, 2, 3].map((i) => newCard({ x: i * 300, y: 0 }));
  delete p.cards[0].extensions;
  setStatus(p.cards[1], 'in-progress');
  setStatus(p.cards[2], 'done');
  setStatus(p.cards[3], 'done');
  p.extensions ||= {};
  p.extensions[GROUPS] = {
    groups: [
      { id: 'group-a', title: 'A', cardIds: [p.cards[2].id, p.cards[3].id], status: 'done' },
    ],
  };
  const store = new ProjectStore();
  store.replace(p);
  return store;
}
const withReview = (draft) => addStatus(draft, { id: 'review', label: 'Review', color: 'violet' });

test('draft mirrors the built-in list and is immutable', () => {
  const store = fixture();
  const draft = statusDraft(store.project);
  assert.deepEqual(
    draft.items.map((x) => x.id),
    BUILTIN_STATUSES.map((x) => x.id),
  );
  assert.ok(draft.items.every((x) => x.label === null));
  const next = renameStatus(draft, 'done', 'Finished');
  assert.equal(draft.items[2].label, null);
  assert.equal(next.items[2].label, 'Finished');
  assert.equal(statusDraftChanged(store.project, draft, labels), false);
  assert.equal(statusDraftChanged(store.project, next, labels), true);
});

test('usage counts a missing key as new and applies the reassignment', () => {
  const store = fixture();
  const usage = statusUsage(store.project);
  assert.deepEqual(usage.get('new'), { cards: 1, groups: 0 });
  assert.deepEqual(usage.get('done'), { cards: 2, groups: 1 });
  const after = statusUsage(
    store.project,
    deleteStatus(statusDraft(store.project), 'done', 'blocked'),
  );
  assert.equal(after.has('done'), false);
  assert.deepEqual(after.get('blocked'), { cards: 2, groups: 1 });
});

test('limit, colour and move rules', () => {
  let draft = statusDraft(blank());
  while (draft.items.length < STATUS_LIMITS.count)
    draft = addStatus(draft, {
      id: 's' + draft.items.length,
      label: 'S' + draft.items.length,
      color: 'teal',
    });
  assert.throws(() => addStatus(draft, { id: 'x', label: 'X', color: 'teal' }), /statusLimit/);
  assert.throws(() => recolorStatus(draft, 'done', 'purple'), /statusColorInvalid/);
  assert.equal(recolorStatus(draft, 'done', 'pink').items[2].color, 'pink');
  const moved = moveStatus(statusDraft(blank()), 'done', -1);
  assert.deepEqual(
    moved.items.slice(1, 3).map((x) => x.id),
    ['done', 'in-progress'],
  );
  assert.deepEqual(moveStatus(moved, 'new', -1).items, moved.items);
});

test('new is locked and the replacement must be another draft status', () => {
  const draft = statusDraft(blank());
  assert.throws(() => deleteStatus(draft, 'new', 'done'), /statusDefaultLocked/);
  assert.throws(() => deleteStatus(draft, 'done', 'done'), /statusInvalid/);
  assert.throws(() => deleteStatus(draft, 'done', 'nope'), /statusInvalid/);
});

test('delete chains compose', () => {
  const draft = deleteStatus(
    deleteStatus(withReview(statusDraft(blank())), 'review', 'blocked'),
    'blocked',
    'cancelled',
  );
  assert.deepEqual(draft.reassign, { review: 'cancelled', blocked: 'cancelled' });
});

test('draft issues: required, duplicate (trimmed, case-insensitive on displayed names), limit', () => {
  let draft = renameStatus(statusDraft(blank()), 'done', '   ');
  assert.deepEqual(statusDraftIssues(draft, labels), [{ code: 'statusNameRequired', index: 2 }]);
  draft = renameStatus(statusDraft(blank()), 'done', ' new ');
  assert.deepEqual(statusDraftIssues(draft, labels), [
    { code: 'statusNameDuplicate', index: 2, name: 'new' },
  ]);
  assert.deepEqual(statusDraftIssues(statusDraft(blank()), labels), []);
  const over = {
    items: Array.from({ length: 13 }, (_, i) => ({ id: 's' + i, label: 'S' + i, color: 'blue' })),
    reassign: {},
  };
  assert.ok(statusDraftIssues(over, labels).some((x) => x.code === 'statusLimit'));
});

test('apply writes the list, trims labels and omits built-in names', () => {
  const store = fixture();
  const draft = renameStatus(
    renameStatus(withReview(statusDraft(store.project)), 'done', ' Done '),
    'blocked',
    ' Stuck ',
  );
  store.commit((p) => applyStatusList(p, draft, labels));
  const items = store.project.extensions[STATUSES].items;
  assert.deepEqual(
    items.find((x) => x.id === 'done'),
    { id: 'done', color: 'green' },
  );
  assert.deepEqual(
    items.find((x) => x.id === 'blocked'),
    { id: 'blocked', label: 'Stuck', color: 'red' },
  );
  assert.deepEqual(items.at(-1), { id: 'review', label: 'Review', color: 'violet' });
});

test('one commit reassigns notes and groups; one Undo restores everything', () => {
  const store = fixture();
  const before = JSON.stringify(store.project);
  const draft = deleteStatus(withReview(statusDraft(store.project)), 'done', 'new');
  let result;
  store.commit((p) => (result = applyStatusList(p, draft, labels)));
  assert.deepEqual(result, { changed: true, moved: { cards: 2, groups: 1 } });
  assert.equal(store.undoStack.length, 1);
  assert.deepEqual(store.project.cards.map(effectiveStatus), ['new', 'in-progress', 'new', 'new']);
  assert.equal(STATUS in (store.project.cards[2].extensions || {}), false);
  assert.equal(store.project.extensions[GROUPS].groups[0].status, 'new');
  store.undo();
  assert.equal(JSON.stringify(store.project), before);
});

test('deleting to a custom status keeps the value; reverting to built-in drops the extension', () => {
  const store = fixture();
  const draft = deleteStatus(withReview(statusDraft(store.project)), 'in-progress', 'review');
  store.commit((p) => applyStatusList(p, draft, labels));
  assert.equal(effectiveStatus(store.project.cards[1]), 'review');
  const back = statusDraft(blank());
  const reset = { ...back, reassign: { review: 'in-progress' } };
  store.commit((p) => applyStatusList(p, reset, labels));
  assert.equal(STATUSES in (store.project.extensions || {}), false);
  assert.equal(effectiveStatus(store.project.cards[1]), 'in-progress');
});

test('an unchanged draft is a no-op commit', () => {
  const store = fixture();
  let result;
  const committed = store.commit((p) => (result = applyStatusList(p, statusDraft(p), labels)));
  assert.equal(committed, false);
  assert.deepEqual(result, { changed: false, moved: { cards: 0, groups: 0 } });
});
