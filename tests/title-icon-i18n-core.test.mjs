import test from 'node:test';
import assert from 'node:assert/strict';
import { dictionaries, issueMessage, setLocale } from '../assets/js/i18n/index.js';

const keys = [
  'inspectorTitleIconSection',
  'titleIconChoose',
  'titleIconChooseHint',
  'titleIconRemove',
  'titleIconNone',
  'titleIconHint',
  'titleIconTooLarge',
  'titleIconInvalid',
  'errorTitleIconInvalid',
  'titleIconGuide',
];

test('title icon keys exist in both locales', () => {
  for (const locale of ['vi', 'en'])
    for (const key of keys)
      assert.ok(String(dictionaries[locale][key] ?? '').trim(), locale + ':' + key);
});

test('titleIconInvalid issue maps to its translated message', () => {
  for (const locale of ['vi', 'en']) {
    setLocale(locale);
    assert.equal(
      issueMessage({ code: 'titleIconInvalid' }),
      dictionaries[locale].errorTitleIconInvalid,
    );
  }
  setLocale('vi');
});
