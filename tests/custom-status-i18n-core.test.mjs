import test from 'node:test';
import assert from 'node:assert/strict';
import { dictionaries, issueMessage, setLocale, statusLabel } from '../assets/js/i18n/index.js';

const COLORS = [
  'Blue',
  'Amber',
  'Green',
  'Red',
  'Slate',
  'Violet',
  'Teal',
  'Pink',
  'Brown',
  'Indigo',
];
const KEYS = [
  'statusEditList',
  'statusEditorTitle',
  'statusEditorHint',
  'statusEditorNameFor',
  'statusEditorColorFor',
  'statusEditorPreview',
  'statusEditorUsage',
  'statusEditorUsageOne',
  'statusEditorUsageGroups',
  'statusEditorUsageGroupsOne',
  'statusEditorMoveUp',
  'statusEditorMoveDown',
  'statusEditorDelete',
  'statusEditorDefaultLocked',
  'statusEditorAdd',
  'statusEditorNewName',
  'statusEditorNewNameN',
  'statusEditorDefaultTag',
  'statusEditorLimit',
  'statusEditorNameRequired',
  'statusEditorNameDuplicate',
  'statusEditorSave',
  'statusDeleteTitle',
  'statusDeleteBody',
  'statusDeleteBodyOne',
  'statusDeleteGroups',
  'statusDeleteGroupsOne',
  'statusDeleteReplacement',
  'statusDeleteConfirm',
  'statusListSaved',
  'statusListSavedMoved',
  'statusListSavedMovedOne',
  'statusUnknownReset',
  'statusUnknownResetOne',
  'errorStatusUnknown',
  'errorStatusDefaultMissing',
  'errorStatusLabelMissing',
  'statusesGuide',
  'statusGuide',
  ...COLORS.map((name) => 'statusColor' + name),
];

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('custom status keys exist in both languages with equal placeholders', () => {
  for (const key of KEYS) {
    assert.equal(typeof dictionaries.vi[key], 'string', 'vi ' + key);
    assert.equal(typeof dictionaries.en[key], 'string', 'en ' + key);
    assert.deepEqual(placeholders(dictionaries.vi[key]), placeholders(dictionaries.en[key]), key);
  }
});

test('statusLabel prefers the custom label, then the built-in name, then the id', () => {
  setLocale('en');
  assert.equal(statusLabel('review', 'Review'), 'Review');
  assert.equal(statusLabel('done', 'Shipped'), 'Shipped');
  assert.equal(statusLabel('done'), dictionaries.en.statusDone);
  assert.equal(statusLabel('done', null), dictionaries.en.statusDone);
  assert.equal(statusLabel('review'), 'review');
  setLocale('vi');
  assert.equal(statusLabel('done'), dictionaries.vi.statusDone);
});

test('status validator issue codes map to translated messages', () => {
  setLocale('en');
  for (const [code, key] of [
    ['statusUnknown', 'errorStatusUnknown'],
    ['statusDefaultMissing', 'errorStatusDefaultMissing'],
    ['statusLabelMissing', 'errorStatusLabelMissing'],
  ])
    assert.equal(issueMessage({ code }), dictionaries.en[key]);
  setLocale('vi');
});

test('Format Guide documents the status list contract in both languages', () => {
  for (const locale of ['vi', 'en']) {
    const guide = dictionaries[locale].statusesGuide;
    for (const needle of ['card-atlas:statuses', '12', '40', 'indigo', 'new', 'in-progress'])
      assert.ok(guide.includes(needle), locale + ' ' + needle);
  }
});
