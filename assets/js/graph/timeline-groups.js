import { ownerOf } from './card-scope.js';
import { descendantGroups, groupCardIds, groupTree } from './card-groups.js';
import { timelineEntries } from './timeline.js';

/**
 * @typedef {{ id: string, title: string, description: string, memberIds: string[] }} TimelineGroup
 * @typedef {{
 *   groups: TimelineGroup[],
 *   groupsOf: Map<string, string[]>,
 *   ungrouped: string[],
 * }} TimelineGroups
 */

/** @type {WeakMap<object, TimelineGroups>} */
const groupsCache = new WeakMap();

/**
 * Timeline groups are the outermost project-board groups (card-atlas:groups, no parent). A group's
 * members are its frame notes (nested groups included) plus the sources of the arrows of the group
 * and of its subgroups, limited to Timeline (owner-less) notes. Nested groups are annotations and
 * get no group of their own; groups without a Timeline member (e.g. node-board groups) are dropped.
 * Members follow Timeline order; groups follow their first member's order, ties by groups array
 * order. Cached per committed snapshot; callers must not mutate the result.
 * @param {any} project @returns {TimelineGroups}
 */
export function timelineGroups(project) {
  const cached = groupsCache.get(project);
  if (cached) return cached;
  const cards = /** @type {any[]} */ (project.cards || []);
  const ownerless = new Set(cards.filter((card) => !ownerOf(card)).map((card) => card.id));

  // Timeline order: scheduled entries, then unscheduled.
  const model = timelineEntries(project);
  const order = [...model.entries.map((entry) => entry.id), ...model.unscheduled];
  const rank = new Map(order.map((id, index) => [id, index]));
  const rankOf = (/** @type {string} */ id) => /** @type {number} */ (rank.get(id));

  const { byId } = groupTree(project);
  /** @type {{ id: string, title: string, description: string, memberIds: string[] }[]} */
  const found = [];
  for (const group of byId.values()) {
    if (group.parentId && byId.has(group.parentId)) continue;
    const linkSources = [group.id, ...descendantGroups(project, group.id)].flatMap((id) =>
      (byId.get(id).links || []).map((/** @type {any} */ link) => link.source),
    );
    const memberIds = [...new Set([...groupCardIds(project, group.id), ...linkSources])]
      .filter((id) => ownerless.has(id) && rank.has(id))
      .sort((a, b) => rankOf(a) - rankOf(b));
    if (!memberIds.length) continue;
    found.push({
      id: group.id,
      title: group.title,
      description: group.description || '',
      memberIds,
    });
  }
  // Array.prototype.sort is stable, so ties keep groups array order.
  found.sort((a, b) => rankOf(a.memberIds[0]) - rankOf(b.memberIds[0]));

  /** @type {Map<string, string[]>} */
  const groupsOf = new Map();
  for (const group of found)
    for (const memberId of group.memberIds) {
      const list = groupsOf.get(memberId);
      if (list) list.push(group.id);
      else groupsOf.set(memberId, [group.id]);
    }
  const result = { groups: found, groupsOf, ungrouped: order.filter((id) => !groupsOf.has(id)) };
  groupsCache.set(project, result);
  return result;
}
