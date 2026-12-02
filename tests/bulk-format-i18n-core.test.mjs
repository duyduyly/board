import assert from 'node:assert/strict';
import test from 'node:test';
import en from '../assets/js/i18n/en.js';
import vi from '../assets/js/i18n/vi.js';

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const KEYS = {
  selectionFormat: [],
  selectionFormatHint: [],
  bulkFormatHeading: ['count'],
  bulkFormatHeadingOne: ['count'],
  bulkFormatPinnedSkipped: ['count'],
  bulkFormatPinnedSkippedOne: ['count'],
  bulkFormatAllPinned: [],
  bulkFormatMixed: [],
  bulkFormatKeep: [],
  bulkFormatReset: ['property'],
  bulkFormatSurface: [],
  bulkFormatText: [],
  bulkFormatFontSizeHint: [],
  bulkFormatTextHint: [],
  bulkFormatTextTabHint: [],
  bulkFormatApplied: ['count'],
  bulkFormatAppliedOne: ['count'],
  bulkFormatAppliedSkippedOne: ['count', 'pinned'],
  bulkFormatAppliedSkipped: ['count', 'pinned'],
  bulkFormatNoChange: [],
  bulkFormatFitOverflow: ['title'],
  bulkFormatInvalid: [],
};

test('bulk format keys exist in vi and en with matching placeholders', () => {
  for (const [key, expected] of Object.entries(KEYS)) {
    for (const [locale, dict] of [
      ['vi', vi],
      ['en', en],
    ]) {
      assert.equal(typeof dict[key], 'string', `${locale}.${key}`);
      assert.ok(dict[key].trim().length > 0, `${locale}.${key} is empty`);
      assert.deepEqual(placeholders(dict[key]), expected, `${locale}.${key} placeholders`);
    }
  }
});

test('quickHelpSelectBody mentions Format in both locales', () => {
  assert.match(vi.quickHelpSelectBody, /Định dạng/);
  assert.match(en.quickHelpSelectBody, /Format/);
});
