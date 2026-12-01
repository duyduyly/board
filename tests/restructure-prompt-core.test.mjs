import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  RESTRUCTURE_ASSET,
  RESTRUCTURE_SOURCE,
  TIMELINE_ASSET,
  TIMELINE_SOURCE,
  promptText,
} from '../scripts/sync-prompt.mjs';

test('the restructure prompt asset matches docs/project-restructure-prompt.md', async () => {
  const expected = promptText(await readFile(RESTRUCTURE_SOURCE, 'utf8'));
  const asset = (await readFile(RESTRUCTURE_ASSET, 'utf8')).replace(/\r\n/g, '\n');
  assert.equal(asset, expected, 'Run `npm run sync:prompt` after editing ' + RESTRUCTURE_SOURCE);
});

test('the restructure prompt names the contract shapes and the safety rules', async () => {
  const asset = await readFile(RESTRUCTURE_ASSET, 'utf8');
  for (const needle of [
    'card-atlas:groups',
    'card-atlas:timeline',
    'card-atlas:owner',
    'card-atlas:mind-map',
    'card-atlas:schedule',
    '"version": "1.0"',
    'KHÔNG BAO GIỜ bịa ngày',
    'giữ `id`',
    'Chỉ trả về JSON',
    'không code fence',
  ])
    assert.ok(asset.includes(needle), 'missing: ' + needle);
  assert.doesNotMatch(asset, /Nothing after the closing rule/);
});

test('the timeline prompt asset matches docs/project-timeline-prompt.md', async () => {
  const expected = promptText(await readFile(TIMELINE_SOURCE, 'utf8'));
  const asset = (await readFile(TIMELINE_ASSET, 'utf8')).replace(/\r\n/g, '\n');
  assert.equal(asset, expected, 'Run `npm run sync:prompt` after editing ' + TIMELINE_SOURCE);
});

test('the timeline prompt always enables the Timeline with outermost phase groups', async () => {
  const asset = await readFile(TIMELINE_ASSET, 'utf8');
  for (const needle of [
    'card-atlas:timeline',
    'card-atlas:schedule',
    'card-atlas:groups',
    'card-atlas:owner',
    'KHÔNG BAO GIỜ bịa ngày',
    'nhóm ngoài cùng',
    '2 đến 5',
    'MỘT NODE trên Timeline',
    'chip lọc',
    'suy ra từ lịch của các note thành viên',
    'giữ `id`',
    'Chỉ trả về JSON',
    'không code fence',
  ])
    assert.ok(asset.includes(needle), 'missing: ' + needle);
  assert.doesNotMatch(asset, /Nothing after the closing rule/);
});
