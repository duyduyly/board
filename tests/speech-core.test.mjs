import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPEECH,
  SPEECH_LIMITS,
  cardSpeech,
  hasSpeech,
  setSpeech,
} from '../assets/js/graph/card-speech.js';

test('cardSpeech fills defaults and returns null when absent or blank', () => {
  assert.equal(cardSpeech({}), null);
  assert.equal(cardSpeech({ extensions: { [SPEECH]: { text: '   ' } } }), null);
  assert.deepEqual(cardSpeech({ extensions: { [SPEECH]: { text: 'hello' } } }), {
    text: 'hello',
    lang: 'en-US',
    rate: 1,
  });
  const full = { text: 'colour', lang: 'en-GB', rate: 0.8 };
  assert.deepEqual(cardSpeech({ extensions: { [SPEECH]: full } }), full);
  assert.equal(hasSpeech({ extensions: { [SPEECH]: { text: 'x' } } }), true);
  assert.equal(hasSpeech({}), false);
});

test('setSpeech omits defaults and reports whether anything changed', () => {
  const card = {};
  assert.equal(setSpeech(card, { text: 'hello', lang: 'en-US', rate: 1 }), true);
  assert.deepEqual(card.extensions[SPEECH], { text: 'hello' });
  assert.equal(setSpeech(card, { text: 'hello', lang: 'en-US', rate: 1 }), false);
  assert.equal(setSpeech(card, { text: 'hello', lang: 'en-GB', rate: 1.5 }), true);
  assert.deepEqual(card.extensions[SPEECH], { text: 'hello', lang: 'en-GB', rate: 1.5 });
});

test('blank text removes the key and an emptied extensions object', () => {
  const card = { extensions: { [SPEECH]: { text: 'hello' } } };
  assert.equal(setSpeech(card, { text: '  ', lang: 'en-US', rate: 1 }), true);
  assert.equal('extensions' in card, false);
  assert.equal(setSpeech(card, { text: '' }), false);
  const other = { extensions: { 'card-atlas:status': { value: 'done' }, [SPEECH]: { text: 'a' } } };
  setSpeech(other, null);
  assert.deepEqual(Object.keys(other.extensions), ['card-atlas:status']);
});

test('setSpeech rejects out-of-contract values without touching the card', () => {
  const card = { extensions: { [SPEECH]: { text: 'keep' } } };
  for (const bad of [
    { text: 'a', lang: 'fr-FR' },
    { text: 'a', rate: 0.4 },
    { text: 'a', rate: 2.1 },
    { text: 'a', rate: '1' },
    { text: 'a'.repeat(SPEECH_LIMITS.text + 1) },
  ]) {
    assert.throws(() => setSpeech(card, bad), /speechInvalid/);
  }
  assert.deepEqual(card.extensions[SPEECH], { text: 'keep' });
  assert.equal(setSpeech(card, { text: 'a'.repeat(SPEECH_LIMITS.text) }), true);
});
