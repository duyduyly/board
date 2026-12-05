import {
  BUILTIN_STATUSES,
  DEFAULT_STATUS,
  STATUS,
  STATUSES,
  STATUS_COLORS,
  STATUS_LIMITS,
  effectiveStatus,
  isBuiltinStatus,
  statusDefinitions,
} from './card-status.js';
import { cardGroups } from './card-groups.js';

/**
 * Pure helpers for editing the project status list as a draft. Every helper returns a new draft;
 * nothing touches the store, the DOM or i18n (the built-in label lookup is injected).
 * @typedef {{ id: string, label: string | null, color: string }} DraftStatus
 * @typedef {{ items: DraftStatus[], reassign: Record<string, string> }} StatusDraft
 * @typedef {{ builtinLabel: (id: string) => string }} StatusLabels
 */

/** @param {StatusDraft} draft @param {string} id @returns {number} */
const indexOf = (draft, id) => draft.items.findIndex((x) => x.id === id);

/** @param {StatusDraft} draft @param {string} id */
function requireItem(draft, id) {
  const index = indexOf(draft, id);
  if (index < 0) throw new Error('statusInvalid');
  return index;
}

/** @param {StatusDraft} draft @param {(items: DraftStatus[]) => void} edit @returns {StatusDraft} */
function withItems(draft, edit) {
  const items = draft.items.map((item) => ({ ...item }));
  edit(items);
  return { items, reassign: { ...draft.reassign } };
}

/** Draft seeded from the committed status list; no reassignment yet. @param {any} project @returns {StatusDraft} */
export const statusDraft = (project) => ({
  items: statusDefinitions(project).map((item) => ({
    id: item.id,
    label: item.label ?? null,
    color: item.color,
  })),
  reassign: {},
});

/**
 * Notes and manual groups per status after the draft reassignment. A note without the key counts as
 * the default status. Statuses outside the draft are ignored.
 * @param {any} project @param {StatusDraft} [draft]
 * @returns {Map<string, { cards: number, groups: number }>}
 */
export function statusUsage(project, draft = statusDraft(project)) {
  const usage = new Map(draft.items.map((item) => [item.id, { cards: 0, groups: 0 }]));
  const bump = (/** @type {string | undefined} */ id, /** @type {'cards' | 'groups'} */ kind) => {
    const entry = usage.get(
      draft.reassign[/** @type {string} */ (id)] ?? /** @type {string} */ (id),
    );
    if (entry) entry[kind]++;
  };
  for (const card of project.cards) bump(effectiveStatus(card), 'cards');
  for (const group of cardGroups(project))
    if (group.status !== undefined) bump(group.status, 'groups');
  return usage;
}

/**
 * Appends a status; throws statusLimit at the maximum and statusInvalid for a repeated id.
 * @param {StatusDraft} draft @param {{ id: string, label: string, color: string }} added @returns {StatusDraft}
 */
export function addStatus(draft, { id, label, color }) {
  if (draft.items.length >= STATUS_LIMITS.count) throw new Error('statusLimit');
  if (indexOf(draft, id) >= 0) throw new Error('statusInvalid');
  checkColor(color);
  return withItems(draft, (items) => items.push({ id, label, color }));
}

/** @param {string} color */
function checkColor(color) {
  if (!STATUS_COLORS.includes(/** @type {any} */ (color))) throw new Error('statusColorInvalid');
}

/** @param {StatusDraft} draft @param {string} id @param {string | null} label @returns {StatusDraft} */
export function renameStatus(draft, id, label) {
  const index = requireItem(draft, id);
  return withItems(draft, (items) => (items[index].label = label));
}

/** @param {StatusDraft} draft @param {string} id @param {string} color @returns {StatusDraft} */
export function recolorStatus(draft, id, color) {
  const index = requireItem(draft, id);
  checkColor(color);
  return withItems(draft, (items) => (items[index].color = color));
}

/** Moves a status one step (-1 up, 1 down); a move past either end is a no-op. */
export function moveStatus(
  /** @type {StatusDraft} */ draft,
  /** @type {string} */ id,
  /** @type {number} */ delta,
) {
  const from = requireItem(draft, id);
  const to = from + Math.sign(delta);
  if (to < 0 || to >= draft.items.length) return withItems(draft, () => {});
  return withItems(draft, (items) => items.splice(to, 0, ...items.splice(from, 1)));
}

/**
 * Removes a status and sends its notes and groups to `replacement`. Earlier reassignments that
 * pointed at the removed id are redirected, so one lookup always reaches a surviving status.
 * @param {StatusDraft} draft @param {string} id @param {string} replacement @returns {StatusDraft}
 */
export function deleteStatus(draft, id, replacement) {
  if (id === DEFAULT_STATUS) throw new Error('statusDefaultLocked');
  const index = requireItem(draft, id);
  if (replacement === id || indexOf(draft, replacement) < 0) throw new Error('statusInvalid');
  const next = withItems(draft, (items) => items.splice(index, 1));
  for (const key of Object.keys(next.reassign))
    if (next.reassign[key] === id) next.reassign[key] = replacement;
  next.reassign[id] = replacement;
  return next;
}

/**
 * Blocking problems of a draft, in item order. `name` is the displayed (trimmed) name.
 * @param {StatusDraft} draft @param {StatusLabels} labels
 * @returns {{ code: 'statusNameRequired' | 'statusNameDuplicate' | 'statusLimit', index?: number, name?: string }[]}
 */
export function statusDraftIssues(draft, { builtinLabel }) {
  /** @type {ReturnType<typeof statusDraftIssues>} */
  const issues = [];
  const seen = new Set();
  draft.items.forEach((item, index) => {
    const name = (item.label ?? builtinLabel(item.id)).trim();
    if (!name) return issues.push({ code: 'statusNameRequired', index });
    const key = name.toLowerCase();
    if (seen.has(key)) issues.push({ code: 'statusNameDuplicate', index, name });
    seen.add(key);
  });
  if (draft.items.length > STATUS_LIMITS.count) issues.push({ code: 'statusLimit' });
  return issues;
}

/** Items as they would be stored: trimmed labels, built-in labels omitted. */
function storedItems(
  /** @type {DraftStatus[]} */ items,
  /** @type {StatusLabels} */ { builtinLabel },
) {
  return items.map((item) => {
    const label = item.label === null ? '' : item.label.trim();
    const keep = label && !(isBuiltinStatus(item.id) && label === builtinLabel(item.id));
    return {
      id: item.id,
      ...(keep ? { label } : {}),
      color: item.color,
    };
  });
}

const sameItems = (/** @type {any[]} */ a, /** @type {any[]} */ b) =>
  a.length === b.length &&
  a.every(
    (x, i) => x.id === b[i].id && x.color === b[i].color && (x.label ?? '') === (b[i].label ?? ''),
  );

/** True when the stored list equals the built-in one. */
const isBuiltinList = (/** @type {any[]} */ items) => sameItems(items, BUILTIN_STATUSES);

/** Reassignments that actually move something. @param {StatusDraft} draft */
const moves = (draft) => Object.entries(draft.reassign).filter(([from, to]) => from !== to);

/**
 * Whether saving the draft would change the project (list, labels, colours, order or reassignment).
 * @param {any} project @param {StatusDraft} draft @param {StatusLabels} labels
 */
export function statusDraftChanged(project, draft, labels) {
  const current = storedItems(statusDraft(project).items, labels);
  return !sameItems(storedItems(draft.items, labels), current) || moves(draft).length > 0;
}

/**
 * Writes the draft into the project inside ONE store command: the list (or no extension when it
 * equals the built-in list), then reassigns notes (to the default drops the key) and manual group
 * statuses. O(N + G). Returns what changed so the caller can toast.
 * @param {any} p @param {StatusDraft} draft @param {StatusLabels} labels
 * @returns {{ changed: boolean, moved: { cards: number, groups: number } }}
 */
export function applyStatusList(p, draft, labels) {
  const changed = statusDraftChanged(p, draft, labels);
  const moved = { cards: 0, groups: 0 };
  if (!changed) return { changed, moved };
  const items = storedItems(draft.items, labels);
  if (isBuiltinList(items)) {
    delete p.extensions?.[STATUSES];
    if (p.extensions && !Object.keys(p.extensions).length) delete p.extensions;
  } else {
    p.extensions ||= {};
    p.extensions[STATUSES] = { items };
  }
  const target = new Map(moves(draft));
  if (!target.size) return { changed, moved };
  for (const card of p.cards) {
    const to = target.get(effectiveStatus(card));
    if (to === undefined) continue;
    moved.cards++;
    if (to === DEFAULT_STATUS) {
      delete card.extensions[STATUS];
      if (!Object.keys(card.extensions).length) delete card.extensions;
    } else {
      card.extensions ||= {};
      card.extensions[STATUS] = { value: to };
    }
  }
  for (const group of cardGroups(p)) {
    const to = target.get(group.status);
    if (to === undefined) continue;
    moved.groups++;
    group.status = to;
  }
  return { changed, moved };
}
