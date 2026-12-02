import { ownerOf } from './card-scope.js';
import { cardGroups, groupBackground, groupManualStatus } from './card-groups.js';
import { timelineEntries } from './timeline.js';

/**
 * @typedef {{
 *   id: string, title: string, description: string, memberIds: string[],
 *   start: string | null, end: string | null,
 *   status: string | null, background: string | null,
 * }} TimelineGroup
 * @typedef {{ id: string, title: string, groupIds: string[] }} TimelineChip
 * @typedef {{
 *   groups: TimelineGroup[],
 *   chips: TimelineChip[],
 *   otherIds: string[],
 *   groupsOf: Map<string, string[]>,
 *   ungrouped: string[],
 *   looseIds: string[],
 * }} TimelineGroups
 */

/**
 * Read-only status of a node derived from its members' effective statuses: any in progress means
 * in progress, all done means done, anything else (including blocked/cancelled mixes) is new.
 * @param {string[]} statuses @returns {'new' | 'in-progress' | 'done'}
 */
export function groupStatus(statuses) {
  if (statuses.includes('in-progress')) return 'in-progress';
  return statuses.length && statuses.every((status) => status === 'done') ? 'done' : 'new';
}

/**
 * Notes that only frame the groups from outside, so the Timeline never draws them as cards: every
 * chip (a note with an arrow into a group), every ancestor of a chip through card relations
 * (At Home -> 01. Bedroom -> group) and the direct relation children of those ancestors, so a
 * sibling such as 01. Bedroom stays hidden after its own group is ungrouped. Deeper descendants
 * (the words under a hidden outline note) are ordinary notes. O(N + E).
 * @param {any[]} relations @param {string[]} chipIds @param {Set<string>} ownerlessIds
 * @returns {Set<string>}
 */
function structuralIds(relations, chipIds, ownerlessIds) {
  const edges = relations.filter(
    (relation) => ownerlessIds.has(relation.source) && ownerlessIds.has(relation.target),
  );
  /** @type {Map<string, string[]>} */
  const parents = new Map();
  for (const relation of edges) {
    const list = parents.get(relation.target);
    if (list) list.push(relation.source);
    else parents.set(relation.target, [relation.source]);
  }
  const ancestors = new Set();
  const pending = [...chipIds];
  for (let id = pending.pop(); id !== undefined; id = pending.pop())
    for (const parent of parents.get(id) || [])
      if (!ancestors.has(parent)) {
        ancestors.add(parent);
        pending.push(parent);
      }
  const structural = new Set([...chipIds, ...ancestors]);
  for (const relation of edges) if (ancestors.has(relation.source)) structural.add(relation.target);
  return structural;
}

/** @type {WeakMap<object, TimelineGroups>} */
const groupsCache = new WeakMap();

/**
 * Timeline nodes are the outermost project-board groups (card-atlas:groups, no parent) that frame at
 * least one Timeline (owner-less) note; nested groups count for their outermost group and node-board
 * groups never qualify. Members are the frame notes only, in Timeline order. A group's range is
 * derived from its members' displayed dates (never stored); no dated member means unscheduled.
 * A chip is a Timeline note that is the source of an arrow into a node group or one of its subgroups;
 * node groups without a chip are `otherIds`. Notes outside every node group are `ungrouped`; the ones
 * that are not structural (see `structuralIds`) are `looseIds` and show as plain note cards under
 * "Other". Groups: dated by range, then unscheduled, ties by groups array order. Cached per committed
 * snapshot; callers must not mutate the result.
 * @param {any} project @returns {TimelineGroups}
 */
export function timelineGroups(project) {
  const cached = groupsCache.get(project);
  if (cached) return cached;
  const cards = /** @type {any[]} */ (project.cards || []);
  const ownerless = new Map(
    cards
      .map((card, index) => [card.id, { card, index }])
      .filter(([, item]) => !ownerOf(item.card)),
  );

  // Timeline order: scheduled entries, then unscheduled.
  const model = timelineEntries(project);
  const order = [...model.entries.map((entry) => entry.id), ...model.unscheduled];
  const rank = new Map(order.map((id, index) => [id, index]));
  const dateOf = new Map(model.entries.map((entry) => [entry.id, entry]));

  const allGroups = /** @type {any[]} */ (cardGroups(project));
  const byId = new Map(allGroups.map((group) => [group.id, group]));
  /** @type {Map<string, any[]>} */
  const children = new Map();
  for (const group of allGroups)
    if (group.parentId && byId.has(group.parentId)) {
      const list = children.get(group.parentId);
      if (list) list.push(group);
      else children.set(group.parentId, [group]);
    }
  /** The group and every subgroup, each visited once (cycle safe). @param {any} root */
  const subtree = (root) => {
    const seen = new Set([root.id]);
    const list = [root];
    for (let i = 0; i < list.length; i++)
      for (const child of children.get(list[i].id) || [])
        if (!seen.has(child.id)) {
          seen.add(child.id);
          list.push(child);
        }
    return list;
  };

  /** @type {{ group: TimelineGroup, linkSources: string[] }[]} */
  const found = [];
  allGroups.forEach((group) => {
    if (group.parentId && byId.has(group.parentId)) return;
    const tree = subtree(group);
    const memberIds = [...new Set(tree.flatMap((item) => item.cardIds || []))]
      .filter((id) => ownerless.has(id) && rank.has(id))
      .sort((a, b) => /** @type {number} */ (rank.get(a)) - /** @type {number} */ (rank.get(b)));
    if (!memberIds.length) return;
    let start = null;
    let last = null;
    for (const id of memberIds) {
      const entry = dateOf.get(id);
      if (!entry) continue;
      const entryEnd = entry.end ?? entry.start;
      if (start === null || entry.start < start) start = entry.start;
      if (last === null || entryEnd > last) last = entryEnd;
    }
    found.push({
      group: {
        id: group.id,
        title: group.title,
        description: group.description || '',
        memberIds,
        start,
        end: last !== null && last !== start ? last : null,
        status: groupManualStatus(group),
        background: groupBackground(group),
      },
      linkSources: tree.flatMap((item) =>
        (item.links || []).map((/** @type {any} */ link) => link.source),
      ),
    });
  });
  found.sort((a, b) => {
    const [x, y] = [a.group, b.group];
    if (x.start === null || y.start === null)
      return Number(x.start === null) - Number(y.start === null);
    return (
      (x.start < y.start ? -1 : x.start > y.start ? 1 : 0) ||
      ((x.end ?? x.start) < (y.end ?? y.start)
        ? -1
        : (x.end ?? x.start) > (y.end ?? y.start)
          ? 1
          : 0)
    );
  });
  const groups = found.map((item) => item.group);

  // Chips: link sources in first-linked-group order, ties by card array order.
  /** @type {Map<string, string[]>} */
  const linked = new Map();
  for (const item of found)
    for (const source of item.linkSources) {
      if (!ownerless.has(source)) continue;
      const list = linked.get(source);
      if (!list) linked.set(source, [item.group.id]);
      else if (!list.includes(item.group.id)) list.push(item.group.id);
    }
  const groupRank = new Map(groups.map((group, index) => [group.id, index]));
  const chips = [...linked]
    .map(([id, groupIds]) => ({
      id,
      title: /** @type {any} */ (ownerless.get(id)).card.title,
      groupIds: groupIds.sort(
        (a, b) =>
          /** @type {number} */ (groupRank.get(a)) - /** @type {number} */ (groupRank.get(b)),
      ),
    }))
    .sort(
      (a, b) =>
        /** @type {number} */ (groupRank.get(a.groupIds[0])) -
          /** @type {number} */ (groupRank.get(b.groupIds[0])) ||
        /** @type {any} */ (ownerless.get(a.id)).index -
          /** @type {any} */ (ownerless.get(b.id)).index,
    );
  const chipped = new Set(chips.flatMap((chip) => chip.groupIds));
  const otherIds = groups.filter((group) => !chipped.has(group.id)).map((group) => group.id);

  /** @type {Map<string, string[]>} */
  const groupsOf = new Map();
  for (const group of groups)
    for (const memberId of group.memberIds) {
      const list = groupsOf.get(memberId);
      if (list) list.push(group.id);
      else groupsOf.set(memberId, [group.id]);
    }
  const ungrouped = order.filter((id) => !groupsOf.has(id));
  const structural = chips.length
    ? structuralIds(
        project.relations || [],
        chips.map((chip) => chip.id),
        new Set(ownerless.keys()),
      )
    : new Set();
  const result = {
    groups,
    chips,
    otherIds,
    groupsOf,
    ungrouped,
    looseIds: ungrouped.filter((id) => !structural.has(id)),
  };
  groupsCache.set(project, result);
  return result;
}
