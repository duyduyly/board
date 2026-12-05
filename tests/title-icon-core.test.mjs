import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ICON_LIMITS,
  TITLE_ICON,
  setTitleIcon,
  titleIcon,
  titleIconIssues,
  validIconDataUrl,
} from '../assets/js/graph/title-icon.js';

const b64 = (text) => Buffer.from(text).toString('base64');
const svg = (body) => 'data:image/svg+xml;base64,' + b64(body);
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const WEBP = 'data:image/webp;base64,UklGRg==';
const JPEG = 'data:image/jpeg;base64,/9j/4AAQ';
const GOOD_SVG = svg('<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');

test('valid raster and svg data URLs are accepted', () => {
  for (const src of [PNG, WEBP, JPEG, GOOD_SVG, svg('<?xml version="1.0"?>\n<svg></svg>')])
    assert.equal(validIconDataUrl(src), true);
});

test('invalid data URLs are rejected', () => {
  assert.equal(validIconDataUrl('http://example.com/a.png'), false);
  assert.equal(validIconDataUrl('data:image/gif;base64,R0lGODlh'), false);
  assert.equal(validIconDataUrl('data:image/png;base64,' + 'A'.repeat(ICON_LIMITS.dataUrl)), false);
  assert.equal(validIconDataUrl('data:image/png;base64,@@@'), false);
  assert.equal(validIconDataUrl(svg('<div>not svg</div>')), false);
});

test('unsafe svg markup is rejected', () => {
  for (const body of [
    '<svg><script>alert(1)</script></svg>',
    '<svg><foreignObject></foreignObject></svg>',
    '<svg onload="x()"></svg>',
    '<svg><a href="javascript:x()"></a></svg>',
  ])
    assert.equal(validIconDataUrl(svg(body)), false, body);
});

test('setTitleIcon sets, no-ops and removes', () => {
  const card = { id: 'a' };
  assert.equal(titleIcon(card), null);
  assert.equal(setTitleIcon(card, PNG), true);
  assert.equal(titleIcon(card), PNG);
  assert.equal(setTitleIcon(card, PNG), false);
  assert.equal(setTitleIcon(card, WEBP), true);
  assert.deepEqual(card.extensions[TITLE_ICON], { src: WEBP });
  assert.equal(setTitleIcon(card, null), true);
  assert.equal('extensions' in card, false);
  assert.equal(setTitleIcon(card, null), false);
});

test('removing keeps other extensions', () => {
  const card = {
    extensions: { 'card-atlas:status': { value: 'done' }, [TITLE_ICON]: { src: PNG } },
  };
  assert.equal(setTitleIcon(card, null), true);
  assert.deepEqual(card.extensions, { 'card-atlas:status': { value: 'done' } });
});

test('setTitleIcon throws on an invalid source and leaves the card untouched', () => {
  const card = { id: 'a' };
  assert.throws(() => setTitleIcon(card, 'http://x/y.png'), { message: 'titleIconInvalid' });
  assert.deepEqual(card, { id: 'a' });
});

test('titleIconIssues reports the offending path', () => {
  assert.deepEqual(titleIconIssues({}, 'cards[0]'), []);
  assert.deepEqual(titleIconIssues({ extensions: { [TITLE_ICON]: { src: PNG } } }, 'cards[0]'), []);
  const bad = titleIconIssues({ extensions: { [TITLE_ICON]: { src: 'nope' } } }, 'cards[2]');
  assert.deepEqual(bad, [
    { path: 'cards[2].extensions.card-atlas:title-icon.src', code: 'titleIconInvalid' },
  ]);
  for (const value of ['x', null, [], { src: PNG, extra: 1 }, {}])
    assert.equal(
      titleIconIssues({ extensions: { [TITLE_ICON]: value } }, 'cards[0]').length,
      1,
      JSON.stringify(value),
    );
});
