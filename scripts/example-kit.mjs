// Shared building blocks for the example generators: document components, cards, relations,
// groups, whole projects and 400x300 SVG previews. Pure data builders plus two write helpers.
import fs from 'node:fs/promises';
import { stage } from '../assets/js/json/validator.js';
import { documentText } from '../assets/js/graph/html-document.js';

export const CARD_SIZE = 260;
export const PAPER = { yellow: '#FFF2B0', green: '#E3EFE8', blue: '#E8F0FB', rose: '#F4E4EF' };
export const BORDER = '#B8B488';
export const TEXT = '#23332D';
export const COMMENT_TIME = '2026-11-20T09:00:00.000Z';

const PREVIEW_WIDTH = 400;
const PREVIEW_HEIGHT = 300;
const PREVIEW_BACKGROUND = '#f8f5ec';
const FRAME_STROKE = '#719a88';
const TILE_STROKE = '#809f90';
const ARROW_STROKE = '#b08a4a';
const LABEL_COLOR = '#52675d';
const TILE_HEIGHT = 26;

/** @typedef {string | { tag: string, attributes: Record<string, string>, children: Component[] }} Component */

/**
 * @param {string} tag
 * @param {Component | Component[]} children
 * @param {Record<string, string>} [attributes]
 * @returns {Component}
 */
export function el(tag, children, attributes = {}) {
  return { tag, attributes, children: Array.isArray(children) ? children : [children] };
}

/** @param {number} level @param {string} text */
export const h = (level, text) => el('h' + level, text);
/** @param {string} text */
export const p = (text) => el('p', text);

/** @param {'ul' | 'ol'} tag @param {Component[]} items */
const list = (tag, items) =>
  el(
    tag,
    items.map((item) => el('li', item)),
  );
/** @param {Component[]} items */
export const ul = (items) => list('ul', items);
/** @param {Component[]} items */
export const ol = (items) => list('ol', items);

/** @param {string} kind @param {Component | Component[]} children */
export const alert = (kind, children) => el('div', children, { class: 'alert alert-' + kind });

/** @param {Component[]} head @param {Component[][]} rows */
export const table = (head, rows) =>
  el(
    'table',
    [
      el(
        'thead',
        el(
          'tr',
          head.map((cell) => el('th', cell)),
        ),
      ),
      el(
        'tbody',
        rows.map((row) =>
          el(
            'tr',
            row.map((cell) => el('td', cell)),
          ),
        ),
      ),
    ],
    { class: 'table table-bordered table-sm' },
  );

/** @param {string} language @param {string} text */
export const code = (language, text) =>
  el('pre', el('code', text, { class: 'language-' + language }));

/** @param {string} source Mermaid diagram source. */
export const mermaid = (source) => code('mermaid', source);

/**
 * @typedef {object} NoteSpec
 * @property {string} id
 * @property {string} title
 * @property {string} summary
 * @property {string[]} [tags]
 * @property {number} x
 * @property {number} y
 * @property {string} [color]
 * @property {Component[]} [body]
 * @property {string} [status]
 * @property {{ start: string, end?: string }} [schedule]
 * @property {string[]} [comments]
 * @property {string} [owner]
 * @property {boolean} [pinned]
 * @property {string} [createdDate]
 * @property {{ text: string, lang?: string, rate?: number }} [speech]
 */

/** @param {NoteSpec} spec */
export function note(spec) {
  const {
    id,
    title,
    summary,
    tags = [],
    x,
    y,
    color = PAPER.yellow,
    body = [],
    status,
    schedule,
    comments = [],
    owner,
    pinned = false,
    createdDate,
    speech,
  } = spec;
  const components = [h(1, title), ...body];
  /** @type {Record<string, unknown>} */
  const extensions = {
    'card-atlas:typography': { title: { fontSize: 20 }, summary: { fontSize: 14 } },
    'card-atlas:document': { version: 1, format: 'html-bs5', components },
  };
  if (status) extensions['card-atlas:status'] = { value: status };
  if (schedule) extensions['card-atlas:schedule'] = schedule;
  if (comments.length)
    extensions['card-atlas:comments'] = {
      version: 1,
      items: comments.map((text, n) => ({ id: `${id}-c${n}`, createdAt: COMMENT_TIME, text })),
    };
  if (owner) extensions['card-atlas:owner'] = { nodeId: owner };
  if (pinned || createdDate) {
    /** @type {Record<string, unknown>} */
    const metadata = {};
    if (pinned) metadata.pinned = true;
    if (createdDate) metadata.createdDate = createdDate;
    extensions['card-atlas:metadata'] = metadata;
  }
  if (speech) extensions['card-atlas:speech'] = speech;
  return {
    id,
    title,
    summary,
    type: 'note',
    tags,
    position: { x, y },
    size: { width: CARD_SIZE, height: CARD_SIZE },
    style: { backgroundColor: color, textColor: TEXT, borderColor: BORDER },
    content: documentText({ components }),
    extensions,
  };
}

/**
 * @param {string} source
 * @param {string} target
 * @param {{ id: string, label?: string, description?: string, type?: string, color?: string, line?: string, arrow?: string }} options
 */
export function relation(source, target, options) {
  const {
    id,
    label = '',
    description = '',
    type = 'default',
    color = '#64748b',
    line = 'solid',
    arrow = 'end',
  } = options;
  return { id, source, target, label, description, type, style: { color, line, arrow } };
}

/**
 * @param {{ id: string, title: string, description?: string, parentId?: string, cardIds?: string[], links?: { id: string, source: string }[], status?: string, style?: { backgroundColor: string } }} spec
 */
export function group({ id, title, description, parentId, cardIds = [], links, status, style }) {
  /** @type {Record<string, unknown>} */
  const result = { id, title };
  if (description !== undefined) result.description = description;
  if (parentId !== undefined) result.parentId = parentId;
  result.cardIds = cardIds;
  if (links !== undefined) result.links = links;
  if (status !== undefined) result.status = status;
  if (style !== undefined) result.style = style;
  return result;
}

/**
 * A "Thử nhanh" style guide note: a hint heading plus numbered steps.
 * @param {{ id: string, title?: string, summary: string, steps: Component[], x: number, y: number, color?: string, speech?: { text: string } }} spec
 */
export function guideNote({
  id,
  title = 'Thử nhanh',
  summary,
  steps,
  x,
  y,
  color = PAPER.blue,
  speech,
}) {
  return note({
    id,
    title,
    summary,
    tags: ['hướng-dẫn'],
    x,
    y,
    color,
    body: [h(2, 'Gợi ý'), ol(steps)],
    speech,
  });
}

/**
 * @param {{ title: string, description?: string, cards: object[], relations?: object[], groups?: object[], timeline?: { title?: string, description?: string }, canvas?: object }} spec
 */
export function project({
  title,
  description,
  cards,
  relations = [],
  groups = [],
  timeline,
  canvas = { zoom: 1, position: { x: 0, y: 0 } },
}) {
  /** @type {Record<string, unknown>} */
  const extensions = {};
  if (timeline) extensions['card-atlas:timeline'] = { version: 1, ...timeline };
  if (groups.length) extensions['card-atlas:groups'] = { groups };
  /** @type {Record<string, unknown>} */
  const metadata = { title };
  if (description !== undefined) metadata.description = description;
  /** @type {Record<string, unknown>} */
  const result = { version: '1.0', metadata, canvas, cards, relations };
  if (Object.keys(extensions).length) result.extensions = extensions;
  return result;
}

/**
 * Validates the project (throwing on any error) and writes it as canonical JSON.
 * @param {string | URL} path
 * @param {object} data
 */
export async function writeProject(path, data) {
  const text = JSON.stringify(data, null, 2) + '\n';
  const staged = stage(text);
  if (staged.errors.length) throw new Error(JSON.stringify(staged.errors, null, 2));
  await fs.writeFile(path, text);
}

const escapeXml = (/** @type {string} */ value) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** SVG fragment builders for 400x300 gallery previews (strings, to be joined by writePreview). */
export const svg = {
  open: () =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PREVIEW_WIDTH}" height="${PREVIEW_HEIGHT}" viewBox="0 0 ${PREVIEW_WIDTH} ${PREVIEW_HEIGHT}">\n` +
    `<defs><marker id="head" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="${ARROW_STROKE}"/></marker></defs>`,
  close: () => '</svg>\n',
  background: () =>
    `<rect width="${PREVIEW_WIDTH}" height="${PREVIEW_HEIGHT}" fill="${PREVIEW_BACKGROUND}"/>`,
  /** Dashed group frame with a small label at its top-left corner. */
  frame: (
    /** @type {number} */ x,
    /** @type {number} */ y,
    /** @type {number} */ w,
    /** @type {number} */ height,
    /** @type {string} */ label,
    { dashed = true } = {},
  ) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${height}" rx="6" fill="none" stroke="${FRAME_STROKE}" stroke-width="2"${dashed ? ' stroke-dasharray="5 3"' : ''}/>` +
    svg.label(x + 8, y + 14, label),
  /** Note tile with two text bars; a placeholder tile is dashed and shows "[ ]". */
  tile: (
    /** @type {number} */ x,
    /** @type {number} */ y,
    /** @type {number} */ w,
    /** @type {string} */ paper,
    { placeholder = false } = {},
  ) =>
    placeholder
      ? `<rect x="${x}" y="${y}" width="${w}" height="${TILE_HEIGHT}" rx="2" fill="${paper}" stroke="${TILE_STROKE}" stroke-width="2" stroke-dasharray="4 3"/>` +
        `<text x="${x + w / 2}" y="${y + 17}" text-anchor="middle" fill="${LABEL_COLOR}" font-family="sans-serif" font-size="11" font-weight="600">[ ]</text>`
      : `<rect x="${x}" y="${y}" width="${w}" height="${TILE_HEIGHT}" rx="2" fill="${paper}" stroke="${TILE_STROKE}" stroke-width="2"/>` +
        `<rect x="${x + 6}" y="${y + 7}" width="${Math.max(w - 16, 4)}" height="4" rx="2" fill="${TEXT.toLowerCase()}"/>` +
        `<rect x="${x + 6}" y="${y + 15}" width="${Math.max(w - 12, 4)}" height="3" rx="1.5" fill="${LABEL_COLOR}"/>`,
  label: (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ text) =>
    `<text x="${x}" y="${y}" fill="${LABEL_COLOR}" font-family="sans-serif" font-size="11" font-weight="600">${escapeXml(text)}</text>`,
  arrow: (
    /** @type {number} */ x0,
    /** @type {number} */ y0,
    /** @type {number} */ x1,
    /** @type {number} */ y1,
    { dashed = false } = {},
  ) =>
    `<path d="M${x0},${y0} L${x1},${y1}" fill="none" stroke="${ARROW_STROKE}" stroke-width="2"${dashed ? ' stroke-dasharray="5 3"' : ''} marker-end="url(#head)"/>`,
  /** Plain connector line without an arrowhead, as between a Mind Map root and its branches. */
  branch: (
    /** @type {number} */ x0,
    /** @type {number} */ y0,
    /** @type {number} */ x1,
    /** @type {number} */ y1,
  ) =>
    `<path d="M${x0},${y0} L${x1},${y1}" fill="none" stroke="${FRAME_STROKE}" stroke-width="2"/>`,
};

/**
 * Writes a preview SVG made from svg.* fragments between the standard open/background and close.
 * @param {string | URL} path
 * @param {string[]} parts
 */
export async function writePreview(path, parts) {
  const text = [svg.open(), svg.background(), ...parts, svg.close()].join('\n');
  await fs.writeFile(path, text);
}
