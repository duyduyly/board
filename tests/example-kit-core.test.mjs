import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { stage, serialize } from '../assets/js/json/validator.js';
import { documentText } from '../assets/js/graph/html-document.js';
import {
  PAPER,
  alert,
  code,
  group,
  guideNote,
  h,
  mermaid,
  note,
  ol,
  p,
  project,
  relation,
  svg,
  table,
  ul,
  writePreview,
  writeProject,
} from '../scripts/example-kit.mjs';

function sampleProject() {
  const cards = [
    note({
      id: 'k-a',
      title: 'A',
      summary: 'Alpha',
      tags: ['x'],
      x: 0,
      y: 0,
      status: 'in-progress',
      schedule: { start: '2027-01-04', end: '2027-01-08' },
      comments: ['one', 'two'],
      pinned: true,
      createdDate: '2026-11-20',
      body: [p('text'), ul(['a']), table(['H'], [['c']]), alert('info', 'hi'), code('json', '{}')],
    }),
    note({ id: 'k-b', title: 'B', summary: 'Beta', x: 400, y: 0, color: PAPER.green }),
    note({ id: 'k-c', title: 'C', summary: 'Owned', x: 0, y: 400, owner: 'k-a' }),
    guideNote({ id: 'k-guide', summary: 'Try', steps: ['one', 'two'], x: 800, y: 0 }),
  ];
  return project({
    title: 'Kit',
    description: 'desc',
    cards,
    relations: [relation('k-a', 'k-b', { id: 'k-r1', label: 'goes', type: 'calls' })],
    groups: [
      group({
        id: 'k-g1',
        title: 'Outer',
        cardIds: ['k-b'],
        links: [{ id: 'k-l1', source: 'k-guide' }],
      }),
      group({ id: 'k-g2', title: 'Inner', parentId: 'k-g1', cardIds: ['k-a'] }),
    ],
    timeline: { title: 'Plan', description: 'Goal' },
  });
}

test('kit project stages without errors and round-trips', () => {
  const data = sampleProject();
  const result = stage(JSON.stringify(data));
  assert.deepEqual(result.errors, []);
  const again = stage(serialize(result.project));
  assert.deepEqual(again.errors, []);
  assert.deepEqual(again.project, result.project);
});

test('note builds an html-bs5 document whose content is its plain text', () => {
  const card = note({ id: 'n', title: 'T', summary: 'S', x: 1, y: 2, body: [p('hello')] });
  const doc = card.extensions['card-atlas:document'];
  assert.equal(doc.format, 'html-bs5');
  assert.equal(card.content, documentText(doc));
  assert.equal(card.size.width, 260);
  assert.equal(card.extensions['card-atlas:status'], undefined);
});

test('document helpers produce the Bootstrap component markup', () => {
  assert.equal(alert('warning', 'x').attributes.class, 'alert alert-warning');
  assert.equal(table(['a'], [['b']]).attributes.class, 'table table-bordered table-sm');
  const pre = mermaid('graph TD\nA-->B');
  assert.equal(pre.tag, 'pre');
  assert.equal(pre.children[0].attributes.class, 'language-mermaid');
  assert.equal(h(2, 'x').tag, 'h2');
  assert.equal(ol(['a']).children[0].tag, 'li');
});

test('writeProject writes valid projects and throws on invalid ones', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'example-kit-'));
  try {
    const file = path.join(dir, 'p.json');
    await writeProject(file, sampleProject());
    assert.deepEqual(stage(await fs.readFile(file, 'utf8')).errors, []);
    const bad = sampleProject();
    bad.relations.push(relation('k-a', 'missing', { id: 'k-bad' }));
    await assert.rejects(() => writeProject(path.join(dir, 'bad.json'), bad));
    await assert.rejects(() => fs.access(path.join(dir, 'bad.json')));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('writePreview writes a 400x300 SVG without external references', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'example-kit-'));
  try {
    const file = path.join(dir, 'p.svg');
    await writePreview(file, [
      svg.frame(16, 20, 200, 100, 'A & B', { dashed: true }),
      svg.tile(30, 50, 60, PAPER.blue),
      svg.tile(100, 50, 60, PAPER.rose, { placeholder: true }),
      svg.arrow(90, 63, 100, 63, { dashed: true }),
      svg.branch(10, 10, 20, 20),
    ]);
    const text = await fs.readFile(file, 'utf8');
    assert.match(text, /viewBox="0 0 400 300"/);
    assert.match(text, /A &amp; B/);
    assert.doesNotMatch(text.replace('http://www.w3.org/2000/svg', ''), /https?:/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
