export const STATUS = 'card-atlas:status';
export const STATUS_VALUES = /** @type {const} */ ([
  'new',
  'in-progress',
  'done',
  'blocked',
  'cancelled',
]);
export const DEFAULT_STATUS = 'new';
/** Project extension holding the ordered status list; absent means BUILTIN_STATUSES. */
export const STATUSES = 'card-atlas:statuses';
export const STATUS_COLORS = /** @type {const} */ ([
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
]);
export const STATUS_LIMITS = { count: 12, label: 40, id: 64 };
export const STATUS_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** @typedef {typeof STATUS_VALUES[number]} BuiltinStatusValue */
/** @typedef {string} CardStatusValue Built-in id or a project-defined status id. */
/** @typedef {{ id: string, label?: string, color: typeof STATUS_COLORS[number] }} StatusDefinition */

/** @type {readonly StatusDefinition[]} */
export const BUILTIN_STATUSES = Object.freeze(
  /** @type {StatusDefinition[]} */ ([
    { id: 'new', color: 'blue' },
    { id: 'in-progress', color: 'amber' },
    { id: 'done', color: 'green' },
    { id: 'blocked', color: 'red' },
    { id: 'cancelled', color: 'slate' },
  ]).map((item) => Object.freeze(item)),
);

/** @param {string} id */
export const isBuiltinStatus = (id) => STATUS_VALUES.includes(/** @type {any} */ (id));

/**
 * Status list of a project (the extension items or the built-in list). Uncached and returns copies,
 * so it is safe inside store mutators and the validator.
 * @param {any} project @returns {StatusDefinition[]}
 */
export function statusDefinitions(project) {
  const items = project?.extensions?.[STATUSES]?.items;
  return (Array.isArray(items) ? items : BUILTIN_STATUSES).map((item) => ({ ...item }));
}

/** @param {StatusDefinition[]} items */
const buildSet = (items) => ({ items, byId: new Map(items.map((item) => [item.id, item])) });
const setCache = new WeakMap();
/**
 * Cached status list with an id index. Read paths only: it is keyed on the committed snapshot, so
 * never call it inside a mutator and never mutate the result.
 * @param {any} project @returns {{ items: StatusDefinition[], byId: Map<string, StatusDefinition> }}
 */
export function statusSet(project) {
  if (!project || typeof project !== 'object') return buildSet(statusDefinitions(null));
  let hit = setCache.get(project);
  if (!hit) setCache.set(project, (hit = buildSet(statusDefinitions(project))));
  return hit;
}

/**
 * Contract issues of the status list and of every card/group status value in a raw project.
 * @param {any} raw @returns {{ path: string, code: string, params?: object }[]}
 */
export function statusIssues(raw) {
  /** @type {{ path: string, code: string, params?: object }[]} */
  const issues = [];
  const base = 'extensions.' + STATUSES + '.items';
  const items = raw.extensions?.[STATUSES]?.items;
  const ids = new Set();
  if (Array.isArray(items)) {
    items.forEach((/** @type {any} */ item, /** @type {number} */ i) => {
      if (ids.has(item.id)) issues.push({ path: base + '[' + i + '].id', code: 'duplicateId' });
      ids.add(item.id);
      if (item.label === undefined && !isBuiltinStatus(item.id))
        issues.push({ path: base + '[' + i + '].label', code: 'statusLabelMissing' });
    });
    if (!ids.has(DEFAULT_STATUS)) issues.push({ path: base, code: 'statusDefaultMissing' });
  }
  /** @type {Set<any>} */
  const known = Array.isArray(items) ? ids : new Set(STATUS_VALUES);
  /** @param {string} path @param {any} id */
  const unknown = (path, id) => {
    if (id !== undefined && !known.has(id))
      issues.push({ path, code: 'statusUnknown', params: { id } });
  };
  raw.cards.forEach((/** @type {any} */ card, /** @type {number} */ i) =>
    unknown('cards[' + i + '].extensions.' + STATUS + '.value', card.extensions?.[STATUS]?.value),
  );
  (raw.extensions?.['card-atlas:groups']?.groups || []).forEach(
    (/** @type {any} */ group, /** @type {number} */ i) =>
      unknown('extensions.card-atlas:groups.groups[' + i + '].status', group.status),
  );
  return issues;
}

/**
 * Number of the given cards whose stored status is not defined by the project.
 * @param {any} project @param {any[]} cards @returns {number}
 */
export function unknownStatusCount(project, cards) {
  const { byId } = statusSet(project);
  return cards.filter((card) => {
    const value = cardStatus(card);
    return value !== null && !byId.has(value);
  }).length;
}

/**
 * Resets cards (by id) whose status is not defined by the project to the default; call inside a
 * store command. Returns how many were reset.
 * @param {any} project @param {Iterable<string>} ids @returns {number}
 */
export function resetUnknownStatuses(project, ids) {
  const wanted = new Set(ids);
  const known = new Set(statusDefinitions(project).map((item) => item.id));
  let count = 0;
  for (const card of project.cards) {
    const value = cardStatus(card);
    if (!wanted.has(card.id) || value === null || known.has(value)) continue;
    setStatus(card, null);
    count++;
  }
  return count;
}

/** @param {any} card @returns {CardStatusValue | null} */
export const cardStatus = (card) => card?.extensions?.[STATUS]?.value || null;

/**
 * Status shown for a note: a missing key means the default NEW, so no data migration is needed.
 * @param {any} card @returns {CardStatusValue}
 */
export const effectiveStatus = (card) => cardStatus(card) ?? DEFAULT_STATUS;

/**
 * Sets the card status; call only inside a store commit. Choosing the default drops the key
 * (null means the same), keeping the JSON minimal. Returns false when the effective status is
 * unchanged so callers can skip the commit. With a project the value must be one of its statuses,
 * otherwise only built-in ids are accepted.
 * @param {any} card
 * @param {CardStatusValue | null} value
 * @param {any} [project]
 * @returns {boolean}
 */
export function setStatus(card, value, project = null) {
  if (value !== null) {
    const known = project ? statusDefinitions(project).map((item) => item.id) : STATUS_VALUES;
    if (!known.includes(/** @type {any} */ (value))) throw new Error('statusInvalid');
  }
  const next = value ?? DEFAULT_STATUS;
  if (effectiveStatus(card) === next) return false;
  if (next === DEFAULT_STATUS) {
    delete card.extensions[STATUS];
    if (!Object.keys(card.extensions).length) delete card.extensions;
  } else {
    card.extensions ||= {};
    card.extensions[STATUS] = { value: next };
  }
  return true;
}
