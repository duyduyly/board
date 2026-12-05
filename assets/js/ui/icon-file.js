import DOMPurify from '../../vendor/dompurify-entry.js';
import { readImageFile } from '../detail/image-file.js';
import { ICON_LIMITS, validIconDataUrl } from '../graph/title-icon.js';

/** Value for the file input `accept` attribute. */
export const ICON_FILE_ACCEPT = 'image/png,image/webp,image/jpeg,image/svg+xml';
const RASTER_TYPES = ['image/png', 'image/webp', 'image/jpeg'];
const SVG_TYPE = 'image/svg+xml';
/** Raster sources are only read up to this size; the stored icon is far smaller after resizing. */
const RASTER_SOURCE_BYTES = 10 * 1024 * 1024;
const ICON_PIXELS = 64;
const WEBP_QUALITY = 0.8;
const SVG_PURIFY_CONFIG = { USE_PROFILES: { svg: true }, FORBID_TAGS: ['foreignObject'] };

/** Rejection reasons the editor maps to messages. @typedef {'tooLarge' | 'invalid'} IconFailure */
const fail = (/** @type {IconFailure} */ reason) => Object.assign(new Error(reason), { reason });

/** @param {string} text @returns {string} base64 of the UTF-8 bytes */
function base64Utf8(text) {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return window.btoa(binary);
}

/** SVG is sanitized and re-serialised; the size cap is checked before the file is read. */
async function svgIcon(/** @type {File} */ file) {
  if (file.size > ICON_LIMITS.dataUrl) throw fail('tooLarge');
  const clean = DOMPurify.sanitize(await file.text(), SVG_PURIFY_CONFIG);
  const root = new window.DOMParser().parseFromString(clean, SVG_TYPE);
  if (root.querySelector('parsererror') || root.documentElement.nodeName.toLowerCase() !== 'svg')
    throw fail('invalid');
  return (
    'data:image/svg+xml;base64,' + base64Utf8(new window.XMLSerializer().serializeToString(root))
  );
}

/** Decodes the picture and redraws it inside ICON_PIXELS, keeping the aspect ratio. */
async function rasterIcon(/** @type {File} */ file) {
  if (file.size > RASTER_SOURCE_BYTES) throw fail('tooLarge');
  const image = await readImageFile(file, RASTER_SOURCE_BYTES).catch(() => {
    throw fail('invalid');
  });
  const source = new Image();
  source.src = `data:${image.mimeType};base64,${image.data}`;
  await source.decode();
  const scale = Math.min(1, ICON_PIXELS / Math.max(source.naturalWidth, source.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
  canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height);
  // PNG keeps transparency; WebP is the fallback for a detailed picture that exceeds the cap.
  const png = canvas.toDataURL('image/png');
  return png.length <= ICON_LIMITS.dataUrl ? png : canvas.toDataURL('image/webp', WEBP_QUALITY);
}

/**
 * Turns a user-picked image file into an icon data URL (no network, no URL input).
 * Rejects with an Error whose `reason` is 'tooLarge' or 'invalid'.
 * @param {File | undefined | null} file @returns {Promise<string>}
 */
export async function readIconFile(file) {
  if (!file) throw fail('invalid');
  let icon;
  try {
    if (file.type === SVG_TYPE) icon = await svgIcon(file);
    else if (RASTER_TYPES.includes(file.type)) icon = await rasterIcon(file);
    else throw fail('invalid');
  } catch (error) {
    throw error?.reason ? error : fail('invalid');
  }
  if (icon.length > ICON_LIMITS.dataUrl) throw fail('tooLarge');
  if (!validIconDataUrl(icon)) throw fail('invalid');
  return icon;
}
