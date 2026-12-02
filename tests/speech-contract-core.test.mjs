import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import schema from '../assets/js/json/schema.js';
import { blank, serialize, stage } from '../assets/js/json/validator.js';
import { ProjectStore, newCard } from '../assets/js/store/project-store.js';
import { togglePinned } from '../assets/js/graph/card-metadata.js';
import {
  SPEECH,
  SPEECH_LANGS,
  SPEECH_LIMITS,
  cardSpeech,
  setSpeech,
} from '../assets/js/graph/card-speech.js';
import { copyCards, pasteCards } from '../assets/js/graph/copy-cards.js';
import { selectionFile } from '../assets/js/json/selection-export.js';

const speechSchema = schema.$defs.card.properties.extensions.properties[SPEECH];

const withSpeech = (value) => {
  const p = blank();
  p.cards = [newCard({ x: 0, y: 0 })];
  p.cards[0].extensions = { ...p.cards[0].extensions, [SPEECH]: value };
  return serialize(p);
};
const accepts = (value) => assert.deepEqual(stage(withSpeech(value)).errors, []);
const rejects = (value) => assert.notDeepEqual(stage(withSpeech(value)).errors, []);

function storeWith(value) {
  const p = blank();
  p.cards = [newCard({ x: 0, y: 0 })];
  if (value) setSpeech(p.cards[0], value);
  const store = new ProjectStore();
  store.replace(p);
  return store;
}

test('schema asset matches the module and mirrors the speech limits', async () => {
  assert.deepEqual(speechSchema.properties.lang.enum, [...SPEECH_LANGS]);
  assert.equal(speechSchema.properties.text.maxLength, SPEECH_LIMITS.text);
  assert.equal(speechSchema.properties.rate.minimum, SPEECH_LIMITS.rateMin);
  assert.equal(speechSchema.properties.rate.maximum, SPEECH_LIMITS.rateMax);
  assert.deepEqual(speechSchema.required, ['text']);
  const asset = JSON.parse(await fs.readFile('assets/data/project.schema.json', 'utf8'));
  assert.deepEqual(asset.$defs.card.properties.extensions.properties[SPEECH], speechSchema);
});

test('contract accepts valid speech and rejects malformed speech', () => {
  accepts({ text: 'Hello' });
  accepts({ text: 'Hello', lang: 'en-GB', rate: 0.5 });
  accepts({ text: 'a'.repeat(SPEECH_LIMITS.text), rate: 2 });
  rejects({});
  rejects({ text: '' });
  rejects({ text: '   ' });
  rejects({ text: 'a'.repeat(SPEECH_LIMITS.text + 1) });
  rejects({ text: 'Hi', lang: 'fr-FR' });
  rejects({ text: 'Hi', rate: 0.4 });
  rejects({ text: 'Hi', rate: 2.1 });
  rejects({ text: 'Hi', rate: '1' });
  rejects({ text: 'Hi', extra: true });
  rejects('Hello');
});

test('speech round-trips through stage and serialize', () => {
  const first = serialize(storeWith({ text: 'Good morning', lang: 'en-GB', rate: 1.5 }).project);
  const staged = stage(first);
  assert.deepEqual(staged.errors, []);
  assert.deepEqual(cardSpeech(staged.project.cards[0]), {
    text: 'Good morning',
    lang: 'en-GB',
    rate: 1.5,
  });
  assert.equal(serialize(staged.project), first);
});

test('setting speech is one undo step', () => {
  const store = storeWith(null);
  const before = serialize(store.project);
  store.commit((p) => setSpeech(p.cards[0], { text: 'Hello' }));
  assert.equal(store.undoStack.length, 1);
  assert.equal(cardSpeech(store.project.cards[0]).text, 'Hello');
  store.undo();
  assert.equal(serialize(store.project), before);
});

test('pinned cards reject speech commits', () => {
  const store = storeWith(null);
  store.commit((p) => togglePinned(p.cards[0]));
  const before = serialize(store.project);
  assert.throws(
    () => store.commit((p) => setSpeech(p.cards[0], { text: 'Hello' })),
    /pinnedCardLocked/,
  );
  assert.equal(serialize(store.project), before);
});

test('copy/paste and selection export keep speech', () => {
  const store = storeWith({ text: 'Hello there', rate: 0.8 });
  const ids = [store.project.cards[0].id];
  const snapshot = copyCards(store.project, ids);
  store.commit((p) => pasteCards(p, snapshot, { offset: 20, newId: (k) => `${k}-new` }));
  assert.equal(cardSpeech(store.project.cards[1]).text, 'Hello there');
  const exported = stage(selectionFile(store.project, ids).text);
  assert.deepEqual(exported.errors, []);
  assert.equal(cardSpeech(exported.project.cards[0]).rate, 0.8);
});
