export const TITLE_ICON = 'card-atlas:title-icon';
/** `dataUrl` caps the data URL length in characters (about 64 KB). */
export const ICON_LIMITS = { dataUrl: 64 * 1024 };
/** Raster icons are PNG/WebP/JPEG; SVG is accepted after sanitizing. Always base64. */
export const ICON_DATA_URL_PATTERN =
  '^data:image/(?:(?:png|webp|jpeg)|svg\\+xml);base64,[A-Za-z0-9+/]+={0,2}$';
const ICON_DATA_URL_REGEX = new RegExp(ICON_DATA_URL_PATTERN);
const SVG_DATA_URL = /^data:image\/svg\+xml;base64,/;
// Scripts cannot run in an <img>/CSS image, but a stored icon must still look like plain SVG.
const UNSAFE_SVG = /<script|<foreignObject|\son[a-z]+\s*=|javascript:/i;

/** Pure content check beyond the schema pattern: decodable base64 and, for SVG, plain markup. @param {string} src */
export function validIconDataUrl(src) {
  if (typeof src !== 'string') return false;
  if (src.length > ICON_LIMITS.dataUrl || !ICON_DATA_URL_REGEX.test(src)) return false;
  try {
    const text = globalThis.atob(src.slice(src.indexOf(',') + 1));
    if (!SVG_DATA_URL.test(src)) return true;
    return /^\s*(?:<\?xml[^>]*\?>\s*)?<svg[\s>]/i.test(text) && !UNSAFE_SVG.test(text);
  } catch {
    return false;
  }
}

/** @param {any} card @returns {string | null} the icon data URL of a card, or null when it has none */
export function titleIcon(card) {
  const src = card?.extensions?.[TITLE_ICON]?.src;
  return typeof src === 'string' ? src : null;
}

/**
 * Sets or removes (null) the title icon on a card draft; removing also drops an emptied extensions.
 * Throws Error('titleIconInvalid') for an invalid data URL.
 * @param {any} card @param {string | null} src @returns {boolean} false when nothing changed
 */
export function setTitleIcon(card, src) {
  if (src === null) {
    if (!card.extensions || !(TITLE_ICON in card.extensions)) return false;
    delete card.extensions[TITLE_ICON];
    if (!Object.keys(card.extensions).length) delete card.extensions;
    return true;
  }
  if (!validIconDataUrl(src)) throw new Error('titleIconInvalid');
  if (titleIcon(card) === src && Object.keys(card.extensions[TITLE_ICON]).length === 1)
    return false;
  card.extensions = { ...card.extensions, [TITLE_ICON]: { src } };
  return true;
}

/**
 * Contract issues of a card's title icon; `path` is the card path, such as `cards[0]`.
 * @param {any} card @param {string} path @returns {{ path: string, code: string }[]}
 */
export function titleIconIssues(card, path) {
  const value = card?.extensions?.[TITLE_ICON];
  if (value === undefined) return [];
  const base = path + '.extensions.' + TITLE_ICON;
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return [{ path: base, code: 'titleIconInvalid' }];
  const extra = Object.keys(value).some((key) => key !== 'src');
  if (extra) return [{ path: base, code: 'titleIconInvalid' }];
  if (typeof value.src !== 'string' || !validIconDataUrl(value.src))
    return [{ path: base + '.src', code: 'titleIconInvalid' }];
  return [];
}
