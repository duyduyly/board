import { readFile, readdir, stat, mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, relative, resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual, TextDecoder } from 'node:util';
import { stage, serialize, LIMITS } from '../assets/js/json/validator.js';
import { assertPinnedUnchanged } from '../assets/js/graph/card-lock.js';
import { convertMind } from '../assets/js/graph/convert-mind.js';
import { setTimelineInfo, setSchedule, SCHEDULE, TIMELINE } from '../assets/js/graph/timeline.js';
import { MIND, VIEWS } from '../assets/js/graph/mind-map.js';

/**
 * @typedef {{ type: 'timeline', title?: string, description?: string }
 *   | { type: 'convertMind', rootId: string }
 *   | { type: 'schedule', items: { cardId: string, start: string, end?: string }[] }} Action
 * @typedef {{ type: string, status: 'applied' | 'skipped', reason?: string }} ActionReport
 * @typedef {{ errors: object[], adjustments: number, actions: ActionReport[], changed: boolean }} NormalizeReport
 */

const sha256 = (/** @type {string | Buffer} */ data) =>
  createHash('sha256').update(data).digest('hex');
const clone = (/** @type {any} */ value) => structuredClone(value);

/** Copy of `value` without an empty `extensions` object, so {} and absent compare equal. */
function compact(/** @type {any} */ value) {
  const copy = clone(value);
  if (copy.extensions && !Object.keys(copy.extensions).length) delete copy.extensions;
  return copy;
}

/** Copy of an entity whose `extensions[key]` is dropped (it is the one thing an action may change). */
function without(/** @type {any} */ entity, /** @type {string | null} */ key) {
  const copy = clone(entity);
  if (key && copy.extensions) delete copy.extensions[key];
  return compact(copy);
}

/** Project fields outside cards/relations with the extension parts an action owns removed. */
function projectShell(/** @type {any} */ project, /** @type {Action['type']} */ type) {
  const { cards, relations, ...shell } = clone(project); // eslint-disable-line no-unused-vars
  const ext = shell.extensions;
  if (ext) {
    if (type === 'timeline') delete ext[TIMELINE];
    if (type === 'convertMind') {
      delete ext[MIND];
      // Mind geometry written by convertMind; the Mind viewport and other view data stay checked.
      const views = ext[VIEWS];
      delete views?.mindMap?.positions;
      delete views?.mindMap?.sizes;
      if (views?.mindMap && !Object.keys(views.mindMap).length) delete views.mindMap;
      if (views && !Object.keys(views).length) delete ext[VIEWS];
    }
  }
  return compact(shell);
}

/**
 * Throws when `after` differs from `before` beyond what `type` is allowed to change:
 * timeline -> extensions[card-atlas:timeline]; schedule -> card extensions[card-atlas:schedule];
 * convertMind -> extensions[card-atlas:mind-map] (root, branch/reference kinds on relations) and
 * project-level Mind positions/sizes. Cards (including note text) and relation endpoints/labels/
 * descriptions/styles are never allowed to change.
 */
function assertInvariants(
  /** @type {any} */ before,
  /** @type {any} */ after,
  /** @type {Action['type']} */ type,
) {
  assertPinnedUnchanged(before, after);
  const fail = (/** @type {string} */ what) => {
    throw Error('invariantBroken: ' + what);
  };
  if (!isDeepStrictEqual(projectShell(before, type), projectShell(after, type)))
    fail('project fields');
  if (
    before.cards.length !== after.cards.length ||
    before.cards.some((/** @type {any} */ c, /** @type {number} */ i) => c.id !== after.cards[i].id)
  )
    fail('card ids or order');
  const cardKey = type === 'schedule' ? SCHEDULE : null;
  before.cards.forEach((/** @type {any} */ card, /** @type {number} */ i) => {
    if (!isDeepStrictEqual(without(card, cardKey), without(after.cards[i], cardKey)))
      fail('card ' + card.id);
  });
  if (
    before.relations.length !== after.relations.length ||
    before.relations.some(
      (/** @type {any} */ r, /** @type {number} */ i) => r.id !== after.relations[i].id,
    )
  )
    fail('relation ids or order');
  const relationKey = type === 'convertMind' ? MIND : null;
  before.relations.forEach((/** @type {any} */ relation, /** @type {number} */ i) => {
    if (
      !isDeepStrictEqual(without(relation, relationKey), without(after.relations[i], relationKey))
    )
      fail('relation ' + relation.id);
  });
}

/** Applies one action to a clone of `project`; returns the changed clone or throws with a reason. */
function applyAction(/** @type {any} */ project, /** @type {Action} */ action) {
  let next = clone(project);
  if (action.type === 'timeline') {
    const { title, description } = action;
    if (!next.extensions?.[TIMELINE]) throw Error('timelineOff');
    if (!setTimelineInfo(next, { title, description })) throw Error('noChange');
  } else if (action.type === 'convertMind') {
    next = convertMind(next, action.rootId, null).project;
  } else if (action.type === 'schedule') {
    let changed = false;
    for (const item of action.items) {
      const card = next.cards.find((/** @type {any} */ c) => c.id === item.cardId);
      if (!card) throw Error('cardNotFound: ' + item.cardId);
      changed = setSchedule(card, { start: item.start, end: item.end }) || changed;
    }
    if (!changed) throw Error('noChange');
  } else throw Error('unknownAction');
  return next;
}

/**
 * Stage `text`, apply `actions` and serialize exactly like Export JSON (viewports = the card canvas
 * plus the stored Mind viewport). Files with stage errors come back unchanged. An action that
 * throws, breaks an invariant, or leaves an invalid or oversized project is skipped with a reason.
 * @param {string} text @param {Action[]} [actions] @returns {{ text: string, report: NormalizeReport }}
 */
export function normalizeProject(text, actions = []) {
  const staged = stage(text);
  if (staged.errors.length)
    return {
      text,
      report: { errors: staged.errors, adjustments: 0, actions: [], changed: false },
    };
  let project = staged.project;
  /** @type {ActionReport[]} */
  const applied = [];
  for (const action of actions) {
    try {
      const next = applyAction(project, action);
      assertInvariants(project, next, action.type);
      const check = stage(serialize(next, next.canvas));
      if (check.errors.length) throw Error('invalidResult');
      project = check.project;
      applied.push({ type: action.type, status: 'applied' });
    } catch (error) {
      applied.push({
        type: action?.type,
        status: 'skipped',
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  const output = serialize(project, project.canvas);
  if (Buffer.byteLength(output) > LIMITS.file)
    return {
      text,
      report: {
        errors: [{ path: '$file', code: 'fileLimit' }],
        adjustments: 0,
        actions: applied.map((a) => ({ ...a, status: 'skipped', reason: 'fileLimit' })),
        changed: false,
      },
    };
  return {
    text: output,
    report: {
      errors: [],
      adjustments: staged.adjustments.length,
      actions: applied,
      changed: output !== text,
    },
  };
}

/** Relative (forward slash) paths of every *.json under `directory`, skipping dot-folders. */
async function walk(/** @type {string} */ directory, /** @type {string} */ root = directory) {
  /** @type {string[]} */
  const found = [];
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.')) continue;
    const full = resolve(directory, entry.name);
    if (entry.isDirectory()) found.push(...(await walk(full, root)));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.json'))
      found.push(relative(root, full).split(sep).join('/'));
  }
  return found;
}

async function exists(/** @type {string} */ path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

function parseArguments(/** @type {string[]} */ args) {
  /** @type {{ out?: string, plan?: string, inputs: string[] }} */
  const options = { inputs: [] };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out') options.out = args[++i];
    else if (args[i] === '--plan') options.plan = args[++i];
    else options.inputs.push(args[i]);
  }
  return options;
}

async function main(/** @type {string[]} */ args) {
  const { out, plan, inputs } = parseArguments(args);
  if (!out || !inputs.length) {
    console.error(
      'Usage: node scripts/normalize-project-files.mjs --out NEW_DIRECTORY [--plan PLAN.json] FILE_OR_DIRECTORY [...]',
    );
    process.exitCode = 2;
    return;
  }
  const output = resolve(out);
  if (await exists(output)) throw Error('Output directory already exists: ' + output);
  const plans = plan ? JSON.parse(await readFile(plan, 'utf8')) : {};
  /** @type {Map<string, string>} relative path -> absolute path */
  const files = new Map();
  for (const input of inputs) {
    const path = resolve(input);
    if (path === output || path.startsWith(output + sep))
      throw Error('Output directory must not contain input files');
    const entries = (await stat(path)).isDirectory()
      ? (await walk(path)).map((rel) => [rel, resolve(path, rel)])
      : [[basename(path), path]];
    for (const [rel, absolute] of entries) {
      if (files.has(rel)) throw Error('Duplicate relative path: ' + rel);
      files.set(rel, absolute);
    }
  }
  const reports = [];
  const results = [];
  for (const [rel, absolute] of files) {
    const bytes = await readFile(absolute);
    const before = sha256(bytes);
    const entry = plans[rel];
    let result;
    if (bytes.length > LIMITS.file) {
      result = {
        text: null,
        report: {
          errors: [{ path: '$file', code: 'fileLimit' }],
          adjustments: 0,
          actions: [],
          changed: false,
        },
      };
    } else if (entry?.expectedSha256 && entry.expectedSha256 !== before) {
      result = {
        text: null,
        report: {
          errors: [],
          adjustments: 0,
          actions: (entry.actions || []).map((/** @type {Action} */ a) => ({
            type: a.type,
            status: 'skipped',
            reason: 'expectedSha256Mismatch',
          })),
          changed: false,
        },
      };
    } else {
      result = normalizeProject(new TextDecoder().decode(bytes), entry?.actions || []);
    }
    const data = result.text === null || !result.report.changed ? bytes : Buffer.from(result.text);
    results.push({ rel, data });
    reports.push({
      path: rel,
      sha256Before: before,
      sha256After: sha256(data),
      ...result.report,
    });
  }
  await mkdir(output, { recursive: false });
  for (const { rel, data } of results) {
    const target = resolve(output, 'files', rel);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data, { flag: 'wx' });
  }
  await writeFile(
    resolve(output, 'report.json'),
    JSON.stringify({ createdAt: new Date().toISOString(), files: reports }, null, 2) + '\n',
    { flag: 'wx' },
  );
  console.log(
    JSON.stringify({
      output,
      files: reports.length,
      changed: reports.filter((r) => r.changed).length,
      withErrors: reports.filter((r) => r.errors.length).length,
    }),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
