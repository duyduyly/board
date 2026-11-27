import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { normalizeProject } from '../scripts/normalize-project-files.mjs';
import { stage, serialize } from '../assets/js/json/validator.js';
import { timelineGroups } from '../assets/js/graph/timeline-groups.js';

const MIND = 'card-atlas:mind-map';
const branch = (id, source, target) => ({
  id,
  source,
  target,
  label: '',
  description: '',
  type: 'default',
  style: { color: '#64748b', line: 'solid', arrow: 'end' },
});
const card = (id, y, extensions) => ({
  id,
  title: id,
  summary: '',
  type: 'default',
  tags: [],
  content: 'Note text of ' + id,
  position: { x: 0, y },
  size: { width: 260, height: 190 },
  style: { backgroundColor: '#FFFFFF', textColor: '#0F172A', borderColor: '#CBD5E1' },
  ...(extensions ? { extensions } : {}),
});
const base = (over = {}) => ({
  version: '1.0',
  metadata: { title: 'T', description: '' },
  canvas: { zoom: 1, position: { x: 0, y: 0 } },
  cards: [card('root', 0), card('a', 200), card('b', 400), card('c', 600)],
  relations: [branch('r1', 'root', 'a'), branch('r2', 'a', 'b'), branch('r3', 'a', 'c')],
  extensions: { 'card-atlas:timeline': { version: 1 } },
  ...over,
});
const text = (project) => JSON.stringify(project, null, 2) + '\n';
const pinned = { 'card-atlas:metadata': { pinned: true } };

test('canonical input is returned byte-identical', () => {
  const canonical = serialize(stage(text(base())).project);
  const result = normalizeProject(canonical);
  assert.equal(result.text, canonical);
  assert.equal(result.report.changed, false);
  assert.equal(result.report.adjustments, 0);
});

test('missing defaults are filled like serialize(stage(x).project)', () => {
  const sparse = base({ metadata: { title: 'T' } });
  sparse.cards = [{ id: 'x', title: 'X', position: { x: 0, y: 0 } }];
  sparse.relations = [];
  const input = text(sparse);
  const staged = stage(input);
  const result = normalizeProject(input);
  assert.equal(result.text, serialize(staged.project));
  assert.equal(result.report.changed, true);
  assert.ok(result.report.adjustments > 0);
});

test('timeline action changes only card-atlas:timeline', () => {
  const input = serialize(stage(text(base())).project);
  const result = normalizeProject(input, [{ type: 'timeline', title: 'Plan', description: 'Why' }]);
  assert.deepEqual(result.report.actions, [{ type: 'timeline', status: 'applied' }]);
  const before = JSON.parse(input);
  const after = JSON.parse(result.text);
  assert.deepEqual(after.extensions['card-atlas:timeline'], {
    version: 1,
    title: 'Plan',
    description: 'Why',
  });
  delete after.extensions['card-atlas:timeline'];
  delete before.extensions['card-atlas:timeline'];
  assert.deepEqual(after, before);
});

test('timeline action is skipped when the Timeline is off', () => {
  const plain = base();
  delete plain.extensions;
  const result = normalizeProject(text(plain), [{ type: 'timeline', title: 'Plan' }]);
  assert.equal(result.report.actions[0].status, 'skipped');
  assert.equal(result.report.actions[0].reason, 'timelineOff');
});

test('convertMind creates Timeline groups and leaves note text and cards unchanged', () => {
  const input = serialize(stage(text(base())).project);
  assert.deepEqual(timelineGroups(stage(input).project).groups, []);
  const result = normalizeProject(input, [{ type: 'convertMind', rootId: 'root' }]);
  assert.deepEqual(result.report.actions, [{ type: 'convertMind', status: 'applied' }]);
  const before = JSON.parse(input);
  const after = JSON.parse(result.text);
  assert.deepEqual(after.cards, before.cards);
  assert.equal(after.extensions[MIND].rootId, 'root');
  assert.ok(after.extensions['card-atlas:views'].mindMap.positions.a);
  const groups = timelineGroups(stage(result.text).project).groups;
  assert.ok(groups.length > 0);
  assert.deepEqual(groups[0].memberIds.sort(), ['b', 'c']);
  after.relations.forEach((r, i) => {
    const { extensions, ...rest } = r;
    const oldRest = { ...before.relations[i] };
    delete oldRest.extensions;
    assert.deepEqual(rest, oldRest);
    assert.equal(extensions[MIND].kind, 'branch');
  });
});

test('convertMind on a pinned root is skipped with a reason and the rest still runs', () => {
  const project = base();
  project.cards[0] = card('root', 0, pinned);
  const result = normalizeProject(text(project), [
    { type: 'convertMind', rootId: 'root' },
    { type: 'timeline', title: 'After' },
  ]);
  assert.equal(result.report.actions[0].status, 'skipped');
  assert.ok(result.report.actions[0].reason);
  assert.equal(result.report.actions[1].status, 'applied');
  assert.equal(JSON.parse(result.text).extensions[MIND], undefined);
});

test('schedule sets card-atlas:schedule and skips a pinned card', () => {
  const project = base();
  project.cards[3] = card('c', 600, pinned);
  const input = serialize(stage(text(project)).project);
  const ok = normalizeProject(input, [
    { type: 'schedule', items: [{ cardId: 'a', start: '2026-01-01', end: '2026-01-05' }] },
  ]);
  assert.equal(ok.report.actions[0].status, 'applied');
  const a = JSON.parse(ok.text).cards.find((c) => c.id === 'a');
  assert.deepEqual(a.extensions['card-atlas:schedule'], { start: '2026-01-01', end: '2026-01-05' });
  const locked = normalizeProject(input, [
    { type: 'schedule', items: [{ cardId: 'c', start: '2026-01-01' }] },
  ]);
  assert.equal(locked.report.actions[0].status, 'skipped');
  assert.equal(locked.text, input);
});

test('stage-error file is passed through unchanged', () => {
  const broken = '{"version": "1.0", "cards": 3}';
  const result = normalizeProject(broken, [{ type: 'timeline', title: 'x' }]);
  assert.equal(result.text, broken);
  assert.ok(result.report.errors.length > 0);
  assert.equal(result.report.changed, false);
});

const script = new URL('../scripts/normalize-project-files.mjs', import.meta.url);
const sha = (data) => createHash('sha256').update(data).digest('hex');
const run = (...args) =>
  spawnSync(process.execPath, [script.pathname.replace(/^\/([A-Za-z]:)/, '$1'), ...args], {
    encoding: 'utf8',
  });

test('CLI refuses an existing --out and honors expectedSha256 mismatch', () => {
  const dir = mkdtempSync(join(tmpdir(), 'normalize-'));
  const input = join(dir, 'in');
  mkdirSync(join(input, '.hidden'), { recursive: true });
  const body = text(base());
  writeFileSync(join(input, 'p.json'), body);
  writeFileSync(join(input, '.hidden', 'skip.json'), body);
  const existing = run('--out', dir, input);
  assert.equal(existing.status, 1);
  assert.match(existing.stderr, /already exists/);

  const plan = join(dir, 'plan.json');
  writeFileSync(
    plan,
    JSON.stringify({
      'p.json': { expectedSha256: 'bad', actions: [{ type: 'timeline', title: 'x' }] },
    }),
  );
  const out = join(dir, 'out');
  const done = run('--out', out, '--plan', plan, input);
  assert.equal(done.status, 0, done.stderr);
  assert.ok(!existsSync(join(out, 'files', '.hidden')));
  const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
  assert.equal(report.files.length, 1);
  assert.equal(report.files[0].actions[0].reason, 'expectedSha256Mismatch');
  assert.equal(report.files[0].sha256Before, sha(body));
  assert.equal(report.files[0].changed, false);
});
