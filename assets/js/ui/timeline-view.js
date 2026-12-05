import { ownedCounts } from '../graph/card-scope.js';
import { effectiveStatus, statusSet } from '../graph/card-status.js';
import {
  filterEntries,
  timelineEntries,
  timelineInfo,
  todayIndex,
  todayKey,
} from '../graph/timeline.js';
import { stampTitleIcon } from '../common/title-icon.js';
import { titleIcon } from '../graph/title-icon.js';
import { groupStatus, timelineGroups } from '../graph/timeline-groups.js';
import { calendarDate, dateRange, getLocale, statusLabel, t } from '../i18n/index.js';

const TIMELINE_CREAM = '#FFF5D6';

// Movement before a press on the empty strip becomes a drag, so plain clicks stay clicks.
const DRAG_THRESHOLD = 4;
const DRAG_IGNORE = 'button, a, input, select, textarea, summary, .timeline-card';

const DESCRIPTION_ID = 'timeline-group-description';
const ACTION_SELECTOR = '[data-timeline-action]';
// Strip-level titles only.
const STRIP_TITLE_SELECTOR = '.timeline-entry > article h3 > .timeline-title';
const GROUP_SELECTOR = '[data-group-id]';
// Parts a caller can focus again after an editor closes (see `element`).
const PART_SELECTOR = {
  title: '[data-timeline-action="edit"][data-timeline-field="title"]',
  summary: '[data-timeline-action="edit"][data-timeline-field="summary"]',
  date: '[data-timeline-action="schedule"]',
  status: '[data-timeline-action="status"]',
  open: '[data-timeline-action="open"]',
  color: '[data-timeline-action="color"]',
  board: '[data-timeline-action="board-open"]',
};

/** @param {string} tag @param {string} [className] @param {string} [text] */
function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** @param {string} action @param {string} label @param {string} [className] */
function actionButton(action, label, className) {
  const button = /** @type {HTMLButtonElement} */ (node('button', className, label));
  button.type = 'button';
  button.dataset.timelineAction = action;
  return button;
}

/**
 * Primary footer action: opens the node's own board; the count says how many notes it holds.
 * @param {string} title @param {number} count
 */
function boardButton(title, count) {
  const button = actionButton('board-open', '', 'timeline-board');
  button.dataset.count = String(count);
  button.append(
    node('span', 'timeline-board-label', t('timelineBoardOpen')),
    node(
      'span',
      'timeline-board-count',
      count
        ? t(count === 1 ? 'timelineBoardCountOne' : 'timelineBoardCount', { count })
        : t('timelineBoardEmpty'),
    ),
  );
  const label = t(count === 1 ? 'timelineBoardOpenForOne' : 'timelineBoardOpenFor', {
    title,
    count,
  });
  button.title = label;
  button.setAttribute('aria-label', label);
  return button;
}

/**
 * Text field that opens the shared overview editor (same affordance as a note on the canvas).
 * @param {string} field @param {string} text @param {string} className @param {boolean} pinned
 */
function editButton(field, text, className, pinned) {
  const button = actionButton('edit', text, className);
  button.dataset.timelineField = field;
  button.setAttribute(
    'aria-label',
    pinned ? t('pinnedReadOnly') : t('editOverviewField', { field: t(field), value: text }),
  );
  if (pinned) button.setAttribute('aria-disabled', 'true');
  return button;
}

/** Project label (custom) or the built-in translation, plus the colour token for CSS. */
function statusInfo(project, status) {
  const def = statusSet(project).byId.get(status);
  return { label: statusLabel(status, def?.label), color: def?.color };
}

/** Stamps the status id and its colour so CSS can paint custom and built-in statuses alike. */
function stampStatus(el, status, color) {
  el.dataset.cardStatus = status;
  if (color) el.dataset.statusColor = color;
}

/**
 * Group variant: Auto (derived from the notes) looks softer; a manual status looks like a note's.
 * @param {string} status @param {boolean} manual
 */
function groupStatusChip(info, manual) {
  const chip = actionButton('group-status', '', 'timeline-status-chip');
  const label = info.label;
  chip.append(node('span', 'card-status-text', label));
  chip.classList.toggle('is-derived', !manual);
  const text = t(manual ? 'timelineGroupStatusFor' : 'timelineGroupStatusAutoFor', {
    status: label,
  });
  chip.title = text;
  chip.setAttribute('aria-label', text);
  chip.setAttribute('aria-haspopup', 'menu');
  return chip;
}

/** @param {{ label: string }} info @param {boolean} pinned */
function statusChipButton(info, pinned) {
  const chip = actionButton('status', '', 'timeline-status-chip');
  const label = info.label;
  chip.append(node('span', 'card-status-text', label));
  chip.setAttribute('aria-label', t('statusChangeFor', { status: label }));
  if (pinned) chip.setAttribute('aria-disabled', 'true');
  return chip;
}

/** @param {{ title: string }} card */
function openDetailButton(card) {
  const button = actionButton('open', '', 'timeline-open');
  const text = `${t('openDetail')}: ${card.title}`;
  button.title = text;
  button.setAttribute('aria-label', text);
  return button;
}

/**
 * The colour a note paper shows on the Timeline: the default yellow reads as a softer cream.
 * @param {string | undefined} backgroundColor
 */
export const timelinePaper = (backgroundColor) =>
  /^#fff2b0$/i.test(backgroundColor || '') ? TIMELINE_CREAM : backgroundColor;

/** @param {HTMLElement} article @param {string | undefined} backgroundColor */
function applyPaper(article, backgroundColor) {
  const paper = timelinePaper(backgroundColor);
  if (paper) article.style.setProperty('--card-background', paper);
}

/**
 * Same appearance variables as the canvas card, so the note keeps its own colours. The default
 * yellow note paper reads as a softer cream on the Timeline; other colours stay.
 * @param {HTMLElement} article @param {any} [card]
 */
function applyCardColors(article, card) {
  const { backgroundColor, textColor, borderColor } = card?.style || {};
  applyPaper(article, backgroundColor);
  if (textColor) article.style.setProperty('--card-ink', textColor);
  if (borderColor) article.style.setProperty('--card-border', borderColor);
}

/**
 * Top-right icons of a group node: the pencil edits title and description (group editor), the arrow
 * opens the group's Detail like a note's, and the minus ungroups it after a confirmation.
 * @param {'paint' | 'color' | 'open' | 'remove'} kind @param {string} name
 */
function groupIcon(kind, name) {
  const action = {
    paint: 'group-color',
    color: 'group-edit',
    open: 'group-detail',
    remove: 'group-remove',
  }[kind];
  const key = {
    paint: 'timelineGroupColor',
    color: 'timelineGroupEdit',
    open: 'timelineGroupDetail',
    remove: 'timelineGroupRemove',
  }[kind];
  // The group editor gets a pencil (the palette means quick colour on notes) and is reached from the keyboard via the title.
  const button = actionButton(
    action,
    '',
    { paint: 'timeline-color', color: 'timeline-edit' }[kind] || `timeline-${kind}`,
  );
  if (kind === 'color') button.tabIndex = -1;
  if (kind === 'paint') button.setAttribute('aria-haspopup', 'menu');
  const text = t(key, { name });
  button.title = text;
  button.setAttribute('aria-label', text);
  return button;
}

/** @param {unknown} selection @returns {Set<string>} */
function selectedIds(selection) {
  if (!selection) return new Set();
  if (typeof selection === 'string') return new Set([selection]);
  if (selection instanceof Set || Array.isArray(selection)) return new Set(selection);
  return new Set();
}

/**
 * Timeline surface (HTML overlay in `section#timeline-view`). Reads committed snapshots only and
 * reports user intent through ports; one delegated listener per event type, no per-entry listeners.
 * @param {{
 *   host: HTMLElement,
 *   onOpen: (id: string) => void,
 *   onEdit: (id: string, anchor: HTMLElement, field: string) => void,
 *   onStatus: (id: string, anchor: HTMLElement) => void,
 *   onSchedule: (id: string, anchor: HTMLElement) => void,
 *   onColor: (id: string, anchor: HTMLElement) => void,
 *   onInfo: (field: string, anchor: HTMLElement) => void,
 *   onOpenBoard: (id: string) => void,
 *   onBoard: () => void,
 *   onOverview: () => void,
 *   onAddNote: () => void,
 *   onGroupEdit: (groupId: string, anchor: HTMLElement) => void,
 *   onGroupDetail: (groupId: string, anchor: HTMLElement) => void,
 *   onGroupRemove: (groupId: string, anchor: HTMLElement) => void,
 *   onGroupStatus?: (groupId: string, anchor: HTMLElement) => void,
 *   onGroupColor?: (groupId: string, anchor: HTMLElement) => void,
 *   onGroupOpen: (groupId: string) => void,
 *   onAddGroup: () => void,
 *   isPinned: (id: string) => boolean,
 * }} ports
 */
export function createTimelineView({
  host,
  onOpen,
  onEdit,
  onStatus,
  onSchedule,
  onColor,
  onInfo,
  onOpenBoard,
  onBoard,
  onOverview,
  onAddNote,
  onGroupEdit,
  onGroupDetail,
  onGroupRemove,
  onGroupStatus,
  onGroupColor,
  onGroupOpen,
  onAddGroup,
  isPinned,
}) {
  const filterSelect = /** @type {HTMLSelectElement} */ (
    host.querySelector('#timeline-status-filter')
  );
  const countEl = /** @type {HTMLElement} */ (host.querySelector('.timeline-count'));
  const scrollEl = /** @type {HTMLElement} */ (host.querySelector('.timeline-scroll'));
  const trackEl = /** @type {HTMLElement} */ (host.querySelector('.timeline-track'));
  const unscheduledEl = /** @type {HTMLDetailsElement} */ (
    host.querySelector('.timeline-unscheduled')
  );
  const unscheduledSummary = /** @type {HTMLElement} */ (unscheduledEl.querySelector('summary'));
  const unscheduledList = /** @type {HTMLElement} */ (unscheduledEl.querySelector('ul'));
  const emptyEl = /** @type {HTMLElement} */ (host.querySelector('.timeline-empty'));
  const infoButtons = {
    title: /** @type {HTMLElement} */ (host.querySelector('.timeline-intro-title')),
    description: /** @type {HTMLElement} */ (host.querySelector('.timeline-intro-description')),
  };
  const groupsEl = /** @type {HTMLElement | null} */ (host.querySelector('.timeline-groups'));
  const chipsEl = /** @type {HTMLElement | null} */ (host.querySelector('.timeline-group-chips'));
  const addNoteButton = /** @type {HTMLElement | null} */ (
    host.querySelector('.timeline-toolbar [data-timeline-action="add-note"]')
  );
  const addGroupButton = /** @type {HTMLElement | null} */ (
    host.querySelector('.timeline-toolbar [data-timeline-action="add-group"]')
  );
  const overviewButton = /** @type {HTMLElement | null} */ (
    host.querySelector('.timeline-overview')
  );

  // One line under the chips naming what the highlighted group is for; filled by applyHighlight.
  const descriptionEl = node('p', 'timeline-group-description');
  descriptionEl.id = DESCRIPTION_ID;
  descriptionEl.hidden = true;
  groupsEl?.append(descriptionEl);

  let filter = '';
  // Session only: null (All) | { kind: 'note', id } | { kind: 'other' }; lights the linked groups.
  /** @type {{ kind: 'note', id: string } | { kind: 'other' } | null} */
  let highlight = null;
  let groupData = timelineGroups({ cards: [], relations: [] });
  let shownCount = 0;
  // Group mode: how many of those are group nodes and how many are loose notes.
  let shownGroups = 0;
  let current = { project: null, selection: null };
  /** @type {{ project: any, locale: string, filter: string } | null} */
  let built = null;
  /** @type {Map<string, HTMLElement[]>} */
  let entryEls = new Map();
  /** @type {Map<string, HTMLElement>} */
  let groupEls = new Map();
  // Group mode: member note id -> the group nodes that hold it (a note has no row of its own there).
  /** @type {Map<string, HTMLElement[]>} */
  let memberEls = new Map();
  // Group mode: loose notes (outside every group, not structural) drawn as plain note cards.
  /** @type {Map<string, HTMLElement>} */
  let looseEls = new Map();
  /** @type {Map<string, any>} */
  let cardsById = new Map();
  /** @type {Set<string>} */
  let painted = new Set();
  /** @type {Set<HTMLElement>} */
  let selectedNodes = new Set();
  /** @type {HTMLElement | null} */
  let todayEl = null;

  function buildEntry(card, entry, side, counts) {
    const status = effectiveStatus(card);
    const pinned = isPinned(card.id);
    const range = dateRange(entry.start, entry.end);
    const li = node('li', 'timeline-entry');
    li.dataset.cardId = card.id;
    const info = statusInfo(current.project, status);
    stampStatus(li, status, info.color);
    li.dataset.side = side;
    li.dataset.dateSource = entry.source;

    const date = actionButton('schedule', range, 'timeline-date');
    if (entry.source === 'card-date')
      date.append(node('span', 'timeline-date-source', t('cardDate')));
    date.setAttribute('aria-label', t('scheduleEditFor', { range }));
    if (pinned) date.setAttribute('aria-disabled', 'true');

    const title = node('h3');
    stampTitleIcon(title, titleIcon(card));
    const colorButton = actionButton('color', '', 'timeline-color');
    const colorText = t(pinned ? 'quickColorPinnedHint' : 'quickColor');
    colorButton.title = colorText;
    colorButton.setAttribute('aria-label', t('quickColor'));
    colorButton.setAttribute('aria-haspopup', 'menu');
    if (pinned) colorButton.setAttribute('aria-disabled', 'true');
    title.append(
      editButton('title', card.title, 'timeline-title', pinned),
      colorButton,
      openDetailButton(card),
    );

    const chip = statusChipButton(info, pinned);

    const footer = node('footer', 'timeline-card-footer');
    footer.append(chip, boardButton(card.title, counts.get(card.id) || 0));

    const article = node('article', 'timeline-card');
    applyCardColors(article, card);
    // An empty summary keeps a clickable (placeholder) target so it can still be written here.
    const summary = node('p', 'timeline-summary');
    summary.append(
      editButton(
        'summary',
        card.summary || t('timelineSummaryEmpty'),
        'timeline-summary-edit',
        pinned,
      ),
    );
    if (!card.summary) summary.classList.add('is-empty');
    article.append(title, date, summary, footer);
    li.append(node('span', 'timeline-marker'), article);
    return li;
  }

  function buildUnscheduled(card, counts) {
    const li = node('li');
    li.dataset.cardId = card.id;
    const date = actionButton('schedule', '', 'timeline-schedule-icon');
    date.title = t('timelineSetDate');
    date.setAttribute('aria-label', t('timelineSetDate'));
    if (isPinned(card.id)) date.setAttribute('aria-disabled', 'true');
    li.append(
      editButton('title', card.title, 'timeline-title', isPinned(card.id)),
      boardButton(card.title, counts.get(card.id) || 0),
      date,
    );
    return li;
  }

  // The Timeline's own title and purpose; user content, so only the empty prompts are translated.
  function renderInfo(project) {
    const info = timelineInfo(project);
    for (const field of /** @type {const} */ (['title', 'description'])) {
      const button = infoButtons[field];
      const value = info[field];
      button.textContent =
        value || t(field === 'title' ? 'timelineInfoTitleEmpty' : 'timelineInfoDescriptionEmpty');
      button.classList.toggle('is-empty', !value);
      button.title = value;
      button.setAttribute(
        'aria-label',
        t(field === 'title' ? 'timelineInfoEditTitleAria' : 'timelineInfoEditDescriptionAria', {
          value,
        }),
      );
    }
  }

  /** @param {string} kind @param {string} label @param {string} aria @param {number} [count] @param {string} [id] @param {string} [description] */
  function groupChip(kind, label, aria, count, id, description) {
    const chip = actionButton('group', '', 'timeline-group-chip');
    chip.dataset.timelineGroupKind = kind;
    if (id) chip.dataset.timelineChip = id;
    const name = node('span', 'timeline-group-name', label);
    if (id) chip.title = description ? `${label}\n${description}` : label;
    chip.append(name);
    if (count !== undefined) chip.append(node('span', 'timeline-group-count', String(count)));
    chip.setAttribute('aria-label', aria);
    return chip;
  }

  // Chips are the notes that link into node groups, plus "Other"; with no link there is nothing to filter.
  function renderGroups() {
    if (!groupsEl || !chipsEl) return;
    const { chips: noteChips, otherIds, looseIds } = groupData;
    const otherCount = otherIds.length + looseIds.length;
    groupsEl.hidden = !noteChips.length;
    const chips = [];
    if (noteChips.length) {
      chips.push(groupChip('all', t('timelineGroupAll'), t('timelineGroupAll')));
      for (const chip of noteChips) {
        const count = chip.groupIds.length;
        const aria = t(count === 1 ? 'timelineGroupNoteChipAriaOne' : 'timelineGroupNoteChipAria', {
          name: chip.title,
          count,
        });
        chips.push(
          groupChip('note', chip.title, aria, count, chip.id, cardsById.get(chip.id)?.summary),
        );
      }
      if (otherCount) {
        const aria = t(otherCount === 1 ? 'timelineGroupOtherAriaOne' : 'timelineGroupOtherAria', {
          count: otherCount,
        });
        chips.push(groupChip('other', t('timelineGroupOther'), aria, otherCount));
      }
    }
    chipsEl.replaceChildren(...chips);
    chipsEl.classList.toggle('is-overflowing', chipsEl.scrollWidth > chipsEl.clientWidth + 1);
  }

  /** @returns {Set<string> | null} group ids to keep lit, null when nothing is highlighted */
  function highlightedIds() {
    const active = highlight;
    if (!active) return null;
    if (active.kind === 'other') return new Set(groupData.otherIds);
    const chip = groupData.chips.find((candidate) => candidate.id === active.id);
    return new Set(chip ? chip.groupIds : []);
  }

  // Class toggles only, so changing the highlight never rebuilds the strip (CC-31).
  function applyHighlight() {
    const active = highlight;
    const lit = highlightedIds();
    const description = active?.kind === 'note' ? cardsById.get(active.id)?.summary || '' : '';
    for (const chip of chipsEl?.querySelectorAll('.timeline-group-chip') || []) {
      const { timelineGroupKind: kind, timelineChip: id } = /** @type {HTMLElement} */ (chip)
        .dataset;
      const pressed = active
        ? kind === active.kind && (kind !== 'note' || id === active.id)
        : kind === 'all';
      chip.setAttribute('aria-pressed', String(pressed));
      // A long chip row scrolls sideways; keep the chosen chip reachable without animation.
      if (pressed && kind !== 'all')
        /** @type {HTMLElement} */ (chip).scrollIntoView({ inline: 'nearest', block: 'nearest' });
      if (pressed && kind === 'note' && description)
        chip.setAttribute('aria-describedby', DESCRIPTION_ID);
      else chip.removeAttribute('aria-describedby');
    }
    descriptionEl.textContent = description;
    descriptionEl.hidden = !description;
    let visible = 0;
    for (const [id, el] of groupEls) {
      el.classList.toggle('is-dimmed', !!lit && !lit.has(id));
      if (lit?.has(id)) visible += 1;
    }
    // Loose notes belong to "Other": lit there, dimmed under any note chip.
    const looseLit = !active || active.kind === 'other';
    for (const el of looseEls.values()) el.classList.toggle('is-dimmed', !looseLit);
    if (lit && looseLit) visible += looseEls.size;
    setCount(countText(visible, !!lit));
  }

  // The count is ellipsised in a narrow toolbar, so the full text is also its tooltip.
  function setCount(text) {
    countEl.textContent = text;
    countEl.title = text;
  }

  /** @param {number} visible lit items @param {boolean} highlighted */
  function countText(visible, highlighted) {
    if (!groupData.groups.length) return t('timelineCount', { count: shownCount });
    const notes = looseEls.size;
    if (highlighted)
      return t(notes ? 'timelineGroupHighlightCountItems' : 'timelineGroupHighlightCountGroups', {
        count: visible,
        total: shownCount,
      });
    if (notes) return t('timelineCountMixed', { groups: shownGroups, notes });
    return t(shownGroups === 1 ? 'timelineCountGroupsOne' : 'timelineCountGroups', {
      count: shownGroups,
    });
  }

  // A highlight whose chip note (or "Other") no longer exists falls back to All.
  function dropStaleHighlight() {
    const active = highlight;
    if (!active) return;
    const { chips, otherIds, looseIds } = groupData;
    const stale =
      active.kind === 'other'
        ? !chips.length || !(otherIds.length || looseIds.length)
        : !chips.some((chip) => chip.id === active.id);
    if (stale) highlight = null;
  }

  /** @param {typeof highlight} next */
  function setHighlight(next) {
    const same =
      next &&
      highlight &&
      next.kind === highlight.kind &&
      next.id === /** @type {any} */ (highlight).id;
    highlight = same ? null : next;
    applyHighlight();
  }

  /** Title button and the member count that opens the group's notes on Note Board. */
  function buildGroupParts(group, members) {
    const title = actionButton('group-edit', group.title, 'timeline-title timeline-group-title');
    title.setAttribute('aria-label', t('timelineGroupEdit', { name: group.title }));
    const count = members.length;
    // Styled like the note's board button; the member count is its text.
    const toggle = actionButton('group-open', '', 'timeline-board timeline-group-toggle');
    toggle.dataset.count = String(count);
    toggle.append(
      node(
        'span',
        'timeline-board-count',
        t(count === 1 ? 'timelineGroupMembersOne' : 'timelineGroupMembers', { count }),
      ),
    );
    const label = t(count === 1 ? 'timelineGroupOpenOne' : 'timelineGroupOpen', {
      name: group.title,
      count,
    });
    toggle.title = label;
    toggle.setAttribute('aria-label', label);
    return { title, toggle };
  }

  /** Dated group node on the strip; its range is derived from the notes, never stored. */
  function buildGroupNode(group, members, side) {
    const { title, toggle } = buildGroupParts(group, members);
    const li = node('li', 'timeline-entry timeline-group-node');
    li.dataset.groupId = group.id;
    li.dataset.side = side;
    // Auto status and the default paper come from the members; a stored status/colour overrides them.
    const derived = groupStatus(group.memberIds.map((id) => effectiveStatus(cardsById.get(id))));
    const status = group.status ?? derived;
    const info = statusInfo(current.project, status);
    stampStatus(li, status, info.color);
    const heading = node('h3');
    heading.append(
      title,
      groupIcon('paint', group.title),
      groupIcon('color', group.title),
      groupIcon('open', group.title),
      groupIcon('remove', group.title),
    );
    const date = node('span', 'timeline-date is-derived', dateRange(group.start, group.end));
    date.append(node('span', 'timeline-date-source', t('timelineGroupDateDerived')));
    date.title = t('timelineGroupDateDerivedHint');
    const summary = node('p', 'timeline-summary timeline-group-summary', group.description);
    summary.hidden = !group.description;
    const footer = node('footer', 'timeline-card-footer');
    footer.append(groupStatusChip(info, !!group.status), toggle);
    const article = node('article', 'timeline-card');
    if (group.background) applyPaper(article, group.background);
    else applyCardColors(article, cardsById.get(group.memberIds[0]));
    article.append(heading, date, summary, footer);
    li.append(node('span', 'timeline-marker'), article);
    return li;
  }

  /** Group without any dated note: a row under "Unscheduled". */
  function buildGroupRow(group, members) {
    const { title, toggle } = buildGroupParts(group, members);
    const li = node('li', 'timeline-group-row');
    li.dataset.groupId = group.id;
    li.append(title, groupIcon('open', group.title), groupIcon('remove', group.title), toggle);
    return li;
  }

  // The filter lists the project's statuses in order; "All" stays the static first option.
  function renderFilterOptions(project) {
    const { items, byId } = statusSet(project);
    if (filter && !byId.has(filter)) filter = '';
    const all = filterSelect.options[0];
    filterSelect.replaceChildren(
      all,
      ...items.map((item) => {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = statusLabel(item.id, item.label);
        return option;
      }),
    );
    filterSelect.value = filter;
  }

  function rebuild() {
    const { project } = current;
    renderInfo(project);
    groupData = timelineGroups(project);
    const groupMode = groupData.groups.length > 0;
    cardsById = new Map((project.cards || []).map((card) => [card.id, card]));
    dropStaleHighlight();
    renderGroups();
    if (addNoteButton) addNoteButton.hidden = groupMode;
    if (addGroupButton) addGroupButton.hidden = !groupMode;
    const keepScroll = scrollEl.scrollLeft;
    entryEls = new Map();
    groupEls = new Map();
    memberEls = new Map();
    looseEls = new Map();
    painted = new Set();
    selectedNodes = new Set();
    todayEl = null;
    renderFilterOptions(project);
    const model = timelineEntries(project);
    const counts = ownedCounts(project);
    const cards = cardsById;
    const view = groupMode
      ? buildGroupStrip(model, counts)
      : buildNoteStrip(project, model, counts);

    if (view.items.length) {
      todayEl = node('li', 'timeline-today');
      todayEl.setAttribute('aria-label', `${t('timelineToday')}: ${calendarDate(todayKey())}`);
      todayEl.dataset.label = t('timelineToday');
      view.items.splice(todayIndex(view.dated, todayKey()), 0, todayEl);
    }
    trackEl.replaceChildren(...view.items);

    unscheduledList.replaceChildren(...view.unscheduledItems);
    unscheduledEl.hidden = !view.unscheduledItems.length;
    unscheduledSummary.textContent = t('timelineUnscheduled', {
      count: view.unscheduledItems.length,
    });
    if (!view.total && view.unscheduledItems.length) unscheduledEl.open = true;

    shownCount = view.dated.length + (groupMode ? view.unscheduledItems.length : 0);
    shownGroups = groupMode ? groupEls.size : 0;
    renderEmpty(view.total, view.dated.length, view.unscheduledItems.length, cards.size);
    scrollEl.scrollLeft = keepScroll;
    if (overviewButton) overviewButton.hidden = !cards.size;
    applyHighlight();
  }

  /** Legacy strip: one entry per dated note, one row per unscheduled note. */
  function buildNoteStrip(project, model, counts) {
    const dated = filterEntries(project, model.entries, filter || null);
    const unscheduled = filter
      ? model.unscheduled.filter((id) => effectiveStatus(cardsById.get(id)) === filter)
      : model.unscheduled;
    const items = dated.map((entry, index) => {
      const li = buildEntry(cardsById.get(entry.id), entry, index % 2 ? 'below' : 'above', counts);
      entryEls.set(entry.id, [li]);
      return li;
    });
    return {
      dated,
      items,
      unscheduledItems: unscheduled.map((id) => buildUnscheduled(cardsById.get(id), counts)),
      total: model.entries.length,
    };
  }

  /** Sort key of a dated strip item: start, then end (or start). @param {{ start: string, end?: string | null }} range */
  const rangeKey = (range) => [range.start, range.end ?? range.start];
  /** @param {{ start: string, end?: string | null }} a @param {{ start: string, end?: string | null }} b */
  function compareRange(a, b) {
    const [x, y] = [rangeKey(a), rangeKey(b)];
    return (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0) || (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0);
  }

  // Group mode: nodes and loose notes share the strip. A group shows when at least one member
  // matches the status filter (with those members only); a loose note shows when it matches itself.
  function buildGroupStrip(model, counts) {
    const dated = [];
    const undated = [];
    for (const group of groupData.groups) {
      const all = group.memberIds.map((id) => cardsById.get(id)).filter(Boolean);
      // A manual status matches on itself and then shows every member.
      const members =
        filter && group.status === filter
          ? all
          : all.filter((card) => !filter || effectiveStatus(card) === filter);
      if (members.length)
        (group.start === null ? undated : dated).push({
          kind: 'group',
          range: group,
          group,
          members,
        });
    }
    const loose = new Set(groupData.looseIds);
    const matches = (id) => !filter || effectiveStatus(cardsById.get(id)) === filter;
    const looseEntries = model.entries.filter((entry) => loose.has(entry.id));
    const looseDated = looseEntries.filter((entry) => matches(entry.id));
    // Both lists are already in range order; groups win ties so a node never trails its own day.
    const merged = [];
    for (let g = 0, n = 0; g < dated.length || n < looseDated.length;) {
      const takeGroup =
        n >= looseDated.length ||
        (g < dated.length && compareRange(dated[g].range, looseDated[n]) <= 0);
      merged.push(
        takeGroup ? dated[g++] : { kind: 'note', range: looseDated[n], entry: looseDated[n++] },
      );
    }
    const track = (group, members, li) => {
      groupEls.set(group.id, li);
      for (const card of members) {
        const holders = memberEls.get(card.id);
        if (holders) holders.push(li);
        else memberEls.set(card.id, [li]);
      }
      return li;
    };
    const items = merged.map((item, at) => {
      const side = at % 2 ? 'below' : 'above';
      if (item.kind === 'group')
        return track(item.group, item.members, buildGroupNode(item.group, item.members, side));
      const li = buildEntry(cardsById.get(item.entry.id), item.entry, side, counts);
      entryEls.set(item.entry.id, [li]);
      looseEls.set(item.entry.id, li);
      return li;
    });
    const unscheduledItems = [
      ...undated.map(({ group, members }) => track(group, members, buildGroupRow(group, members))),
      ...model.unscheduled
        .filter((id) => loose.has(id) && matches(id))
        .map((id) => {
          const li = buildUnscheduled(cardsById.get(id), counts);
          looseEls.set(id, li);
          return li;
        }),
    ];
    return {
      dated: merged.map((item) => item.range),
      items,
      unscheduledItems,
      total: groupData.groups.filter((group) => group.start !== null).length + looseEntries.length,
    };
  }

  function renderEmpty(total, shown, unscheduledShown, cardCount) {
    emptyEl.hidden = shown > 0;
    if (shown > 0) return emptyEl.replaceChildren();
    if (total)
      return emptyEl.replaceChildren(
        node('p', '', t('timelineFilterEmpty')),
        actionButton('clear-filter', t('timelineClearFilter')),
      );
    if (unscheduledShown)
      return emptyEl.replaceChildren(
        node('p', '', t('timelineAllUnscheduled', { count: unscheduledShown })),
      );
    emptyEl.replaceChildren(
      node('p', '', t(cardCount ? 'timelineFilterEmpty' : 'timelineEmpty')),
      cardCount
        ? actionButton('clear-filter', t('timelineClearFilter'))
        : actionButton('add-note', t('timelineAddNote'), 'timeline-add'),
      ...(cardCount ? [] : [actionButton('board', t('timelineOpenBoard'))]),
    );
  }

  // Scrolls only the strip: scrollIntoView would also move ancestors such as the canvas region.
  /** @param {HTMLElement | null} el */
  function centerInStrip(el) {
    if (!el) return;
    const box = el.getBoundingClientRect();
    const strip = scrollEl.getBoundingClientRect();
    scrollEl.scrollLeft += box.left + box.width / 2 - (strip.left + strip.width / 2);
  }

  function paintSelection() {
    const next = selectedIds(current.selection);
    for (const id of painted)
      if (!next.has(id)) for (const el of entryEls.get(id) || []) el.classList.remove('selected');
    for (const el of selectedNodes) el.classList.remove('has-selected');
    selectedNodes.clear();
    for (const id of next) for (const el of entryEls.get(id) || []) el.classList.add('selected');
    for (const id of next)
      for (const el of memberEls.get(id) || []) {
        el.classList.add('has-selected');
        selectedNodes.add(el);
      }
    painted = new Set([...next].filter((id) => entryEls.has(id)));
  }

  function render({ project, selection }) {
    current = { project, selection };
    const locale = getLocale();
    const same =
      built && built.project === project && built.locale === locale && built.filter === filter;
    if (!same) {
      rebuild();
      built = { project, locale, filter };
    }
    paintSelection();
  }

  function setFilter(value) {
    filter = value;
    if (current.project) render(current);
    else filterSelect.value = filter;
  }

  /** @param {string} id @param {string} part */
  function element(id, part) {
    const selector = PART_SELECTOR[part];
    const owner = [...host.querySelectorAll('[data-card-id]')].find(
      (el) => el.dataset.cardId === id,
    );
    // In group mode a member note's Timeline target is its group node (title button).
    const holder = owner ? null : memberEls.get(id)?.[0];
    const button = owner
      ? (selector && owner.querySelector(selector)) || null
      : (part === 'title' && holder?.querySelector('[data-timeline-action="group-edit"]')) || null;
    // A button inside the closed "Unscheduled" list cannot take focus.
    if (button && unscheduledEl.contains(button)) unscheduledEl.open = true;
    return button;
  }

  // True when the card has a row on the Timeline (entry, unscheduled row or member row).
  /** @param {string} id */
  function shows(id) {
    const { project } = current;
    if (!project) return false;
    const grouped = timelineGroups(project);
    if (grouped.groups.length) return grouped.groupsOf.has(id) || grouped.looseIds.includes(id);
    const model = timelineEntries(project);
    return model.unscheduled.includes(id) || model.entries.some((entry) => entry.id === id);
  }

  /** @param {string} field */
  const infoElement = (field) => infoButtons[field] || null;

  function reveal(id) {
    if (!current.project) return;
    const filteredOut = groupData.groups.length
      ? !memberEls.has(id) && !looseEls.has(id) && shows(id)
      : !entryEls.has(id) && !timelineEntries(current.project).unscheduled.includes(id);
    if (filter && filteredOut) setFilter('');
    const title = /** @type {HTMLElement | null} */ (element(id, 'title'));
    centerInStrip(/** @type {HTMLElement | null} */ (title?.closest('.timeline-entry') || null));
    title?.focus({ preventScroll: true });
  }

  function reset() {
    if (highlight) {
      highlight = null;
      applyHighlight();
    }
    if (filter) setFilter('');
    scrollEl.scrollLeft = 0;
  }

  function scrollToToday() {
    centerInStrip(todayEl);
  }

  host.addEventListener('click', (event) => {
    const button = /** @type {HTMLElement | null} */ (event.target)?.closest?.(ACTION_SELECTOR);
    if (!button || !host.contains(button)) return;
    const action = button.dataset.timelineAction;
    const id = /** @type {HTMLElement | null} */ (button.closest('[data-card-id]'))?.dataset.cardId;
    if (action === 'today') scrollToToday();
    else if (action === 'start') scrollEl.scrollLeft = 0;
    else if (action === 'end') scrollEl.scrollLeft = scrollEl.scrollWidth;
    else if (action === 'info') onInfo(button.dataset.timelineField || 'title', button);
    else if (action === 'board') onBoard();
    else if (action === 'overview') onOverview();
    else if (action === 'add-note') onAddNote();
    else if (action === 'add-group') onAddGroup();
    else if (action === 'group') {
      const { timelineGroupKind: kind, timelineChip: chipId } = button.dataset;
      if (kind === 'all') setHighlight(null);
      else if (kind === 'other') setHighlight({ kind: 'other' });
      else if (chipId) setHighlight({ kind: 'note', id: chipId });
    } else if (
      [
        'group-edit',
        'group-detail',
        'group-remove',
        'group-open',
        'group-status',
        'group-color',
      ].includes(action || '')
    ) {
      const groupId = /** @type {HTMLElement | null} */ (button.closest(GROUP_SELECTOR))?.dataset
        .groupId;
      if (!groupId) return;
      if (action === 'group-edit') onGroupEdit(groupId, button);
      else if (action === 'group-detail') onGroupDetail(groupId, button);
      else if (action === 'group-remove') onGroupRemove(groupId, button);
      else if (action === 'group-status') onGroupStatus?.(groupId, button);
      else if (action === 'group-color') onGroupColor?.(groupId, button);
      else onGroupOpen(groupId);
    } else if (action === 'clear-filter') setFilter('');
    else if (id && action === 'open') onOpen(id);
    else if (id && action === 'edit') onEdit(id, button, button.dataset.timelineField || 'title');
    else if (id && action === 'status') onStatus(id, button);
    else if (id && action === 'schedule') onSchedule(id, button);
    else if (id && action === 'color') onColor(id, button);
    else if (id && action === 'board-open') onOpenBoard(id);
  });

  host.addEventListener('change', (event) => {
    if (event.target === filterSelect) setFilter(filterSelect.value);
  });

  host.addEventListener('keydown', (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!target.matches?.(STRIP_TITLE_SELECTOR) || !trackEl.contains(target)) return;
    const titles = [...trackEl.querySelectorAll(STRIP_TITLE_SELECTOR)];
    const at = titles.indexOf(target);
    const next = {
      ArrowLeft: at - 1,
      ArrowRight: at + 1,
      Home: 0,
      End: titles.length - 1,
    }[event.key];
    if (next === undefined || !titles[next]) return;
    event.preventDefault();
    /** @type {HTMLElement} */ (titles[next]).focus();
  });

  /**
   * Lets a vertical wheel drive a horizontal row when it overflows (the strip, the group chips).
   * Passive:false only so preventDefault can stop the page from scrolling instead.
   * @param {HTMLElement} row
   */
  function wheelScrollsSideways(row) {
    row.addEventListener(
      'wheel',
      (event) => {
        if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
        if (row.scrollWidth <= row.clientWidth) return;
        event.preventDefault();
        row.scrollLeft += event.deltaY;
      },
      { passive: false },
    );
  }
  wheelScrollsSideways(scrollEl);
  if (chipsEl) {
    const chipRow = chipsEl;
    wheelScrollsSideways(chipRow);
    // A fade on the right edge tells that more chips are hidden; it goes once the row ends.
    const markChipOverflow = () =>
      chipRow.classList.toggle(
        'is-overflowing',
        chipRow.scrollWidth - chipRow.scrollLeft - chipRow.clientWidth > 1,
      );
    chipRow.addEventListener('scroll', markChipOverflow, { passive: true });
    new ResizeObserver(markChipOverflow).observe(chipRow);
    // Only the row's scrollLeft moves, so a focused chip is fully visible without scrolling the page.
    chipRow.addEventListener('focusin', (event) => {
      const chip = /** @type {HTMLElement} */ (event.target);
      const left = chip.offsetLeft - chipRow.offsetLeft;
      const right = left + chip.offsetWidth;
      if (left < chipRow.scrollLeft) chipRow.scrollLeft = left;
      else if (right > chipRow.scrollLeft + chipRow.clientWidth)
        chipRow.scrollLeft = right - chipRow.clientWidth;
    });
  }

  // Press-and-drag on the empty strip scrolls it; the preview is only scrollLeft (nothing committed).
  /** @type {{ id: number, x: number, left: number, active: boolean } | null} */
  let drag = null;
  function endDrag() {
    if (!drag) return;
    if (scrollEl.hasPointerCapture(drag.id)) scrollEl.releasePointerCapture(drag.id);
    scrollEl.classList.remove('is-dragging');
    drag = null;
  }
  scrollEl.addEventListener('pointerdown', (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (event.button !== 0 || target.closest(DRAG_IGNORE) || drag) return;
    if (scrollEl.scrollWidth <= scrollEl.clientWidth) return;
    drag = { id: event.pointerId, x: event.clientX, left: scrollEl.scrollLeft, active: false };
  });
  scrollEl.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    if (!drag.active) {
      if (Math.abs(dx) < DRAG_THRESHOLD) return;
      drag.active = true;
      scrollEl.setPointerCapture(drag.id);
      scrollEl.classList.add('is-dragging');
    }
    scrollEl.scrollLeft = drag.left - dx;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    scrollEl.addEventListener(type, endDrag);
  window.addEventListener('blur', endDrag);
  host.addEventListener('keydown', (event) => event.key === 'Escape' && endDrag());

  const context = () => ({ scrollLeft: scrollEl.scrollLeft });
  const restore = ({ scrollLeft }) => {
    scrollEl.scrollLeft = scrollLeft;
  };

  /**
   * A button of a group node or row, to return focus after its Detail closes.
   * @param {string} groupId @param {'edit' | 'detail' | 'remove' | 'status' | 'color'} part
   */
  function groupElement(groupId, part) {
    const owner = [...host.querySelectorAll(GROUP_SELECTOR)].find(
      (el) => /** @type {HTMLElement} */ (el).dataset.groupId === groupId,
    );
    const button = owner?.querySelector(`[data-timeline-action="group-${part}"]`) || null;
    if (button && unscheduledEl.contains(button)) unscheduledEl.open = true;
    return /** @type {HTMLElement | null} */ (button);
  }

  return { render, reveal, shows, element, groupElement, infoElement, reset, context, restore };
}
