import test from 'node:test';
import assert from 'node:assert/strict';
import vi from '../assets/js/i18n/vi.js';
import en from '../assets/js/i18n/en.js';

const TITLE_KEYS = [
  'templateHowTo',
  'templateScenarioLearn',
  'templateBlankLearn',
  'templateScenarioProject',
  'templateBlankProject',
  'templateScenarioNotes',
  'templateBlankNotes',
  'templateScenarioArchitecture',
  'templateBlankArchitecture',
];

test('best-practice template titles exist in both dictionaries', () => {
  for (const [locale, dict] of [
    ['vi', vi],
    ['en', en],
  ]) {
    for (const key of TITLE_KEYS) {
      assert.equal(typeof dict[key], 'string', `${locale}.${key}`);
      assert.ok(dict[key].trim().length > 0, `${locale}.${key} is empty`);
    }
  }
});

test('quickHelpIntro points to the How to use Card Atlas template', () => {
  assert.ok(vi.quickHelpIntro.includes('Cách dùng Card Atlas'));
  assert.ok(en.quickHelpIntro.includes('How to use Card Atlas'));
});
