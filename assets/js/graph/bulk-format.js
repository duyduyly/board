import {
  textFields,
  fontFamilies,
  textStyle,
  uniformProfile,
  TYPOGRAPHY,
} from './card-typography.js';
import { isPinned } from './card-metadata.js';
import { setGeometry, nodeStyle } from './mind-map.js';
import { titleIcon, setTitleIcon, validIconDataUrl } from './title-icon.js';
import { APPEARANCE, appearance } from '../detail/appearance.js';

/** @typedef {'title'|'summary'|'type'} TextField */
/**
 * @typedef {{
 *   backgroundColor?: string, borderColor?: string, borderWidth?: number, textColor?: string,
 *   fontFamily?: 'system'|'serif'|'mono', fontSize?: Partial<Record<TextField, number>>,
 *   titleIcon?: string|null
 * }} BulkFormatPatch
 */
/**
 * Effective values shared by the unpinned notes: the common value, `null` when the notes differ,
 * and `''` for a colour that every note leaves unset. `first` holds the first unpinned note's
 * values (undefined when unset) so a mixed colour input can still show something real.
 * @typedef {{
 *   backgroundColor: string|null, borderColor: string|null, borderWidth: number|null,
 *   textColor: string|null, fontFamily: string|null, fontSize: Record<TextField, number|null>,
 *   titleIcon: string|null, titleIconNotes: number,
 *   first: { backgroundColor?: string, borderColor?: string, textColor?: string }
 * }} BulkFormatValues
 */

export const BULK_LIMITS = { borderWidth: [0, 8], fontSize: [8, 72] };
const HEX = /^#[0-9a-fA-F]{6}$/;
const upper = (value) => (typeof value === 'string' ? value.toUpperCase() : value);

const textColors = (card) => [
  upper(card.style.textColor),
  ...textFields.filter((f) => textStyle(card, f).color).map((f) => upper(textStyle(card, f).color)),
];
const fieldStyles = (card) => Object.fromEntries(textFields.map((f) => [f, textStyle(card, f)]));
const fontFamilyOf = (card, field) => textStyle(card, field).fontFamily ?? 'system';
const fontSizeOf = (card, field) => uniformProfile(card, fieldStyles(card))[field].fontSize;
const isRange = (value, [min, max]) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

// Picture notes render no title, so a title icon on them would stay dormant.
const hasTitle = (card) => !['image', 'image-text'].includes(nodeStyle(card).kind);

const MIXED = Symbol('mixed');

/** Returns the shared value of `read` over `cards` (undefined when all unset), or MIXED. */
function common(cards, read) {
  if (!cards.length) return MIXED;
  const first = read(cards[0]);
  return cards.every((card) => read(card) === first) ? first : MIXED;
}

/** The value `read` yields when every entry agrees, otherwise MIXED. */
function agreed(items, read) {
  const first = read(items[0]);
  return items.every((item) => read(item) === first) ? first : MIXED;
}

const orNull = (value) => (value === MIXED ? null : value);
const colorOrNull = (value) => (value === MIXED ? null : (value ?? ''));

/** @returns {BulkFormatValues} Effective values of the unpinned notes. */
export function bulkFormatValues(cards) {
  const notes = cards.filter((card) => !isPinned(card));
  const [lead] = notes;
  const titled = notes.filter(hasTitle);
  return {
    backgroundColor: colorOrNull(common(notes, (c) => upper(c.style.backgroundColor))),
    borderColor: colorOrNull(common(notes, (c) => upper(c.style.borderColor))),
    borderWidth: orNull(common(notes, (c) => appearance(c).borderWidth)),
    textColor: colorOrNull(common(notes, (c) => agreed(textColors(c), (x) => x))),
    fontFamily: orNull(common(notes, (c) => agreed(textFields, (f) => fontFamilyOf(c, f)))),
    fontSize: Object.fromEntries(
      textFields.map((f) => [f, orNull(common(notes, (c) => fontSizeOf(c, f)))]),
    ),
    titleIcon: titled.length ? colorOrNull(common(titled, (c) => titleIcon(c) ?? '')) : '',
    titleIconNotes: titled.length,
    first: {
      backgroundColor: upper(lead?.style.backgroundColor),
      borderColor: upper(lead?.style.borderColor),
      textColor: lead ? textColors(lead)[0] : undefined,
    },
  };
}

/** @returns {string[]} Names of the invalid patch properties. */
export function bulkPatchIssues(patch) {
  const issues = [];
  for (const key of ['backgroundColor', 'borderColor', 'textColor'])
    if (key in patch && !HEX.test(patch[key])) issues.push(key);
  if ('borderWidth' in patch && !isRange(patch.borderWidth, BULK_LIMITS.borderWidth))
    issues.push('borderWidth');
  if ('fontFamily' in patch && !Object.hasOwn(fontFamilies, patch.fontFamily))
    issues.push('fontFamily');
  if ('fontSize' in patch) {
    for (const [field, size] of Object.entries(patch.fontSize ?? {}))
      if (!textFields.includes(field) || !isRange(size, BULK_LIMITS.fontSize))
        issues.push(`fontSize.${field}`);
  }
  if ('titleIcon' in patch && patch.titleIcon !== null && !validIconDataUrl(patch.titleIcon))
    issues.push('titleIcon');
  return issues;
}

function fieldStyle(card, field) {
  card.extensions ||= {};
  card.extensions[TYPOGRAPHY] ||= {};
  return (card.extensions[TYPOGRAPHY][field] ||= {});
}

function writeColors(card, patch) {
  let changed = false;
  const bg = upper(patch.backgroundColor);
  if (
    bg !== undefined &&
    (upper(card.style.backgroundColor) !== bg ||
      card.extensions?.[APPEARANCE]?.backgroundTransparent)
  ) {
    card.style.backgroundColor = bg;
    if (card.extensions?.[APPEARANCE]?.backgroundTransparent)
      card.extensions[APPEARANCE].backgroundTransparent = false;
    changed = true;
  }
  const border = upper(patch.borderColor);
  if (
    border !== undefined &&
    (upper(card.style.borderColor) !== border || card.extensions?.[APPEARANCE]?.borderTransparent)
  ) {
    card.style.borderColor = border;
    if (card.extensions?.[APPEARANCE]?.borderTransparent)
      card.extensions[APPEARANCE].borderTransparent = false;
    changed = true;
  }
  const ink = upper(patch.textColor);
  if (ink !== undefined) {
    if (upper(card.style.textColor) !== ink) {
      card.style.textColor = ink;
      changed = true;
    }
    for (const field of textFields) {
      const style = textStyle(card, field);
      if (style.color && upper(style.color) !== ink) {
        card.extensions[TYPOGRAPHY][field].color = ink;
        changed = true;
      }
    }
  }
  return changed;
}

/** Writes the typography/appearance parts; returns { changed, refit }. */
function writeFormat(card, patch) {
  let changed = false;
  if ('borderWidth' in patch && appearance(card).borderWidth !== patch.borderWidth) {
    card.extensions ||= {};
    card.extensions[APPEARANCE] = {
      ...card.extensions[APPEARANCE],
      borderWidth: patch.borderWidth,
    };
    changed = true;
  }
  let refit = false;
  for (const field of textFields) {
    if (patch.fontFamily !== undefined && fontFamilyOf(card, field) !== patch.fontFamily) {
      fieldStyle(card, field).fontFamily = patch.fontFamily;
      changed = refit = true;
    }
    const size = patch.fontSize?.[field];
    if (size !== undefined && fontSizeOf(card, field) !== size) {
      fieldStyle(card, field).fontSize = size;
      changed = refit = true;
    }
  }
  if ('titleIcon' in patch && hasTitle(card) && setTitleIcon(card, patch.titleIcon))
    changed = refit = true;
  return { changed, refit };
}

/**
 * Applies the patch to the unpinned notes in `ids`, touching only properties present in the
 * patch and only where the effective value differs. Mutates `project` in place, so callers pass
 * a clone: when `measure(card)` returns null for a Fit note the function throws
 * Error('fitOverflow') carrying `cardId`, and the clone must be discarded.
 * @returns {{ changed: number, pinned: number, refitted: number }}
 */
export function applyBulkFormat(project, ids, patch, { view, measure }) {
  const wanted = new Set(ids);
  const targets = project.cards.filter((card) => wanted.has(card.id));
  const pinned = targets.filter(isPinned).length;
  const refits = [];
  let changed = 0;
  for (const card of targets) {
    if (isPinned(card)) continue;
    const colors = writeColors(card, patch);
    const format = writeFormat(card, patch);
    if (colors || format.changed) changed++;
    if (format.refit && appearance(card).sizeMode === 'fit') refits.push(card);
  }
  for (const card of refits) {
    const size = measure(card);
    if (!size) throw Object.assign(new Error('fitOverflow'), { cardId: card.id });
    setGeometry(project, card.id, view, 'size', size);
  }
  return { changed, pinned, refitted: refits.length };
}
