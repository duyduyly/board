import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const KEYS = [
  'blue',
  'amber',
  'green',
  'red',
  'slate',
  'violet',
  'teal',
  'pink',
  'brown',
  'indigo',
];
const BUILTIN_HEX = {
  light: { blue: '#1f5fae', amber: '#a8590a', green: '#2e7d32', red: '#c0392b', slate: '#5f6b66' },
  dark: { blue: '#3b82d6', amber: '#e0912b', green: '#43a047', red: '#e5534b', slate: '#8a948f' },
};
const read = (name) => readFileSync(new URL(`../assets/css/${name}.css`, import.meta.url), 'utf8');
const css = { light: read('base'), dark: read('theme') };

const token = (source, name) =>
  source.match(new RegExp(`--status-${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`))?.[1].toLowerCase();

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

for (const theme of ['light', 'dark']) {
  test(`every status colour key has bg and ink with AA contrast (${theme})`, () => {
    for (const key of KEYS) {
      const bg = token(css[theme], `${key}-bg`);
      const ink = token(css[theme], `${key}-ink`);
      assert.ok(bg && ink, `${theme} ${key} tokens`);
      assert.ok(
        contrast(bg, ink) >= 4.5,
        `${theme} ${key} contrast ${contrast(bg, ink).toFixed(2)}`,
      );
    }
  });

  test(`built-in colour keys keep their original hex (${theme})`, () => {
    for (const [key, hex] of Object.entries(BUILTIN_HEX[theme])) {
      assert.equal(token(css[theme], `${key}-bg`), hex);
    }
  });
}

test('no per-id status tokens remain in any stylesheet', () => {
  for (const name of ['base', 'theme', 'shapes', 'timeline', 'workspace', 'inspector-grid']) {
    assert.doesNotMatch(read(name), /--status-(new|in-progress|done|blocked|cancelled)-/, name);
  }
});
