import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpeechPlayer, pickVoice } from '../assets/js/ui/speech-player.js';
import { createFakeSynth } from './speech-stub.mjs';

const SPEECH = { text: 'hello', lang: 'en-US', rate: 1 };
const US_LOCAL = { name: 'US local', lang: 'en-US', localService: true };
const US_REMOTE = { name: 'US remote', lang: 'en-US', localService: false };
const GB_LOCAL = { name: 'GB local', lang: 'en-GB', localService: true };

function setup(options) {
  const fake = createFakeSynth(options);
  const changes = [];
  const issues = [];
  const player = createSpeechPlayer({
    ...fake,
    onChange: (id) => changes.push(id),
    onIssue: (key) => issues.push(key),
  });
  return { ...fake, player, changes, issues };
}

test('pickVoice prefers exact language, then local, then base language', () => {
  assert.equal(pickVoice([US_REMOTE, US_LOCAL], 'en-US').voice, US_LOCAL);
  assert.equal(pickVoice([GB_LOCAL, US_LOCAL], 'en-GB').voice, GB_LOCAL);
  assert.equal(pickVoice([GB_LOCAL, US_REMOTE], 'en-US').voice, GB_LOCAL);
  assert.deepEqual(pickVoice([US_REMOTE], 'en-US'), { voice: US_REMOTE, local: false });
  assert.equal(pickVoice([{ name: 'fr', lang: 'fr-FR', localService: true }], 'en-US'), null);
  assert.equal(pickVoice([], 'en-US'), null);
});

test('toggle speaks, then stops the same card', async () => {
  const { player, synth, changes } = setup();
  await player.toggle('a', SPEECH);
  assert.equal(player.current(), 'a');
  assert.deepEqual(synth.spoken, [{ text: 'hello', lang: 'en-US', rate: 1, voiceName: 'Stub US' }]);
  player.toggle('a', SPEECH);
  assert.equal(player.current(), null);
  assert.deepEqual(changes, ['a', null]);
});

test('switching card stops the old one and ignores its stale end', async () => {
  const { player, synth, changes, issues } = setup();
  await player.toggle('a', SPEECH);
  const first = synth.active;
  await player.toggle('b', SPEECH);
  first.onend({});
  first.onerror({ error: 'network' });
  assert.equal(player.current(), 'b');
  assert.deepEqual(issues, []);
  assert.deepEqual(changes, ['a', null, 'b']);
  synth.finish();
  assert.equal(player.current(), null);
});

test('interrupted and canceled are silent; other errors report speechFailed', async () => {
  const { player, synth, issues } = setup();
  await player.speak('a', SPEECH);
  synth.cancel();
  assert.deepEqual(issues, []);
  await player.speak('a', SPEECH);
  synth.active.onerror({ error: 'canceled' });
  assert.deepEqual(issues, []);
  await player.speak('a', SPEECH);
  synth.active.onerror({ error: 'synthesis-failed' });
  assert.deepEqual(issues, ['speechFailed']);
  assert.equal(player.current(), null);
});

test('missing voice and unsupported browser report once without speaking', async () => {
  const none = setup({ voices: [] });
  const wait = none.player.speak('a', SPEECH);
  none.synth.emitVoices([]);
  await wait;
  assert.deepEqual(none.issues, ['speechNoVoice']);
  assert.equal(none.player.current(), null);

  const unsupported = createSpeechPlayer({
    synth: undefined,
    Utterance: undefined,
    onChange: () => assert.fail('no change expected'),
    onIssue: (key) => unsupportedIssues.push(key),
  });
  const unsupportedIssues = [];
  await unsupported.toggle('a', SPEECH);
  assert.deepEqual(unsupportedIssues, ['speechUnsupported']);
});

test('remote-only voice warns once per player but still speaks', async () => {
  const { player, synth, issues } = setup({ voices: [US_REMOTE] });
  await player.speak('a', SPEECH);
  await player.speak('b', SPEECH);
  assert.deepEqual(issues, ['speechRemoteVoice']);
  assert.equal(synth.spoken.length, 2);
});

test('empty voice list waits for voiceschanged', async () => {
  const { player, synth } = setup({ voices: [] });
  const wait = player.speak('a', SPEECH);
  synth.emitVoices([US_LOCAL]);
  await wait;
  assert.equal(synth.spoken[0].voiceName, 'US local');
});

test('voice wait is bounded and stop during the wait cancels the speech', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { player, synth, issues } = setup({ voices: [] });
  const timedOut = player.speak('a', SPEECH);
  t.mock.timers.tick(1500);
  await timedOut;
  assert.deepEqual(issues, ['speechNoVoice']);

  const stopped = player.speak('b', SPEECH);
  player.stop();
  synth.voices = [US_LOCAL];
  t.mock.timers.tick(1500);
  await stopped;
  assert.equal(synth.spoken.length, 0);
  assert.equal(player.current(), null);
});
