import { ownerOf } from './card-scope.js';
import { MIND, mindRootOf, relationKind } from './mind-map.js';
import { timelineEntries } from './timeline.js';

/**
 * @typedef {{ id: string, title: string, memberIds: string[] }} TimelineGroup
 * @typedef {{
 *   rootId: string | null,
 *   groups: TimelineGroup[],
 *   groupsOf: Map<string, string[]>,
 *   ungrouped: string[],
 * }} TimelineGroups
 */

/** @type {WeakMap<object, TimelineGroups>} */
const groupsCache = new WeakMap();

/**
 * Automatic Timeline groups from the project board's Mind Map branches: a non-root Timeline card
 * that is the branch parent of Timeline cards is a group, its members are those children. The group
 * node itself is not a member of its own group, but a nested group node is a member of its parent.
 * Group order follows the first member's Timeline order; members follow Timeline order. Cached per
 * committed snapshot; callers must not mutate the result.
 * @param {any} project @returns {TimelineGroups}
 */
export function timelineGroups(project) {
  const cached = groupsCache.get(project);
  if (cached) return cached;
  const cards = /** @type {any[]} */ (project.cards || []);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const mindRoot = project.extensions?.[MIND] ? mindRootOf(project, null) : undefined;
  const rootId = typeof mindRoot === 'string' && byId.has(mindRoot) ? mindRoot : null;

  // Timeline order: scheduled entries, then unscheduled.
  const model = timelineEntries(project);
  const order = [...model.entries.map((entry) => entry.id), ...model.unscheduled];
  const rank = new Map(order.map((id, index) => [id, index]));
  const onTimeline = (/** @type {string} */ id) => rank.has(id);

  /** @type {Map<string, Set<string>>} parent id -> children (only Timeline cards, root never a child) */
  const children = new Map();
  for (const relation of project.relations || []) {
    if (relationKind(relation) !== 'branch') continue;
    const { source, target } = relation;
    if (!onTimeline(source) || !onTimeline(target) || target === rootId || source === target)
      continue;
    if (!byId.has(source) || ownerOf(byId.get(source)) || ownerOf(byId.get(target))) continue;
    if (!children.has(source)) children.set(source, new Set());
    /** @type {Set<string>} */ (children.get(source)).add(target);
  }

  /** @type {{ id: string, memberIds: string[] }[]} */
  const found = [];
  for (const [parentId, set] of children) {
    if (parentId === rootId) continue;
    const memberIds = [...set].sort(
      (a, b) => /** @type {number} */ (rank.get(a)) - /** @type {number} */ (rank.get(b)),
    );
    found.push({ id: parentId, memberIds });
  }
  found.sort(
    (a, b) =>
      /** @type {number} */ (rank.get(a.memberIds[0])) -
      /** @type {number} */ (rank.get(b.memberIds[0])),
  );

  /** @type {Map<string, string[]>} */
  const groupsOf = new Map();
  for (const group of found)
    for (const memberId of group.memberIds) {
      const list = groupsOf.get(memberId);
      if (list) list.push(group.id);
      else groupsOf.set(memberId, [group.id]);
    }
  const groupIds = new Set(found.map((group) => group.id));
  const ungrouped = order.filter((id) => id !== rootId && !groupIds.has(id) && !groupsOf.has(id));

  const result = {
    rootId,
    groups: found.map((group) => ({
      id: group.id,
      title: byId.get(group.id).title,
      memberIds: group.memberIds,
    })),
    groupsOf,
    ungrouped,
  };
  groupsCache.set(project, result);
  return result;
}
