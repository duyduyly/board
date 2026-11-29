import assert from 'node:assert/strict';
import test from 'node:test';
import en from '../assets/js/i18n/en.js';
import vi from '../assets/js/i18n/vi.js';

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
// [vi placeholders, en placeholders]: the English singular hints name no count.
const KEYS = {
  groupWrap: [[], []],
  groupWrapHint: [['count'], ['count']],
  groupWrapHintOne: [['count'], []],
  groupWrapTimelineHint: [['count'], ['count']],
  groupWrapTimelineHintOne: [['count'], []],
  groupWrapPartial: [[], []],
  groupWrapLevel: [[], []],
  groupWrapTooDeep: [[], []],
  groupWrapCreatedUndo: [[], []],
  groupWrapTimelineDone: [
    ['count', 'title'],
    ['count', 'title'],
  ],
  groupWrapTimelineDoneOne: [
    ['count', 'title'],
    ['count', 'title'],
  ],
};

test('wrap-in-parent keys exist in both locales with the expected placeholders', () => {
  for (const [key, [viSet, enSet]] of Object.entries(KEYS)) {
    assert.equal(typeof vi[key], 'string', `vi.${key}`);
    assert.equal(typeof en[key], 'string', `en.${key}`);
    assert.ok(vi[key].length > 0 && en[key].length > 0, key);
    assert.deepEqual(placeholders(vi[key]), viSet, `vi.${key} placeholders`);
    assert.deepEqual(placeholders(en[key]), enSet, `en.${key} placeholders`);
  }
});

test('English singular variants read correctly for one group', () => {
  assert.doesNotMatch(en.groupWrapHintOne, /groups/);
  assert.doesNotMatch(en.groupWrapTimelineHintOne, /groups|these/);
  assert.doesNotMatch(en.groupWrapTimelineDoneOne, /groups|are annotations/);
  assert.match(en.groupWrapTimelineDoneOne, /is an annotation/);
});

test('groupAlreadyAssigned points at wrapping whole groups', () => {
  assert.match(en.groupAlreadyAssigned, /wrap/i);
  assert.match(vi.groupAlreadyAssigned, /gộp/);
});
