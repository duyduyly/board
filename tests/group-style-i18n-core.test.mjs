import assert from 'node:assert/strict';
import test from 'node:test';
import en from '../assets/js/i18n/en.js';
import vi from '../assets/js/i18n/vi.js';

const KEYS = [
  'statusAutoOption',
  'timelineGroupStatusAutoFor',
  'timelineGroupStatusFor',
  'timelineGroupColor',
  'quickColorAuto',
];

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('group style i18n keys exist in both locales with equal placeholders', () => {
  for (const key of KEYS) {
    assert.equal(typeof vi[key], 'string', `vi.${key}`);
    assert.equal(typeof en[key], 'string', `en.${key}`);
    assert.ok(vi[key] && en[key]);
    assert.deepEqual(placeholders(vi[key]), placeholders(en[key]), key);
  }
});

test('groupsGuide documents group status and style in both locales', () => {
  for (const dict of [vi, en]) {
    assert.match(dict.groupsGuide, /"status"/);
    assert.match(dict.groupsGuide, /"style":\{"backgroundColor":"#E3EFE8"\}/);
  }
});
