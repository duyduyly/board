export const SPEECH = 'card-atlas:speech';
export const SPEECH_LANGS = /** @type {const} */ (['en-US', 'en-GB']);
export const SPEECH_DEFAULTS = { lang: 'en-US', rate: 1 };
export const SPEECH_LIMITS = { text: 1000, rateMin: 0.5, rateMax: 2, rateStep: 0.1 };

/** @typedef {typeof SPEECH_LANGS[number]} SpeechLang */
/** @typedef {{ text: string, lang?: SpeechLang, rate?: number }} SpeechValue */
/** @typedef {{ text: string, lang: SpeechLang, rate: number }} CardSpeechView */

const isBlank = (/** @type {unknown} */ text) => typeof text !== 'string' || !text.trim();

/**
 * Speech settings of a note with defaults filled in; null when absent or blank (the speaker stays hidden).
 * @param {any} card @returns {CardSpeechView | null}
 */
export function cardSpeech(card) {
  const stored = card?.extensions?.[SPEECH];
  if (isBlank(stored?.text)) return null;
  return {
    text: stored.text,
    lang: stored.lang ?? SPEECH_DEFAULTS.lang,
    rate: stored.rate ?? SPEECH_DEFAULTS.rate,
  };
}

/** @param {any} card */
export const hasSpeech = (card) => cardSpeech(card) !== null;

/** @param {SpeechValue} value */
function assertInContract({ text, lang, rate }) {
  const langOk = lang === undefined || SPEECH_LANGS.includes(lang);
  const rateOk =
    rate === undefined ||
    (typeof rate === 'number' && rate >= SPEECH_LIMITS.rateMin && rate <= SPEECH_LIMITS.rateMax);
  if (!langOk || !rateOk || text.length > SPEECH_LIMITS.text) throw new Error('speechInvalid');
}

/**
 * Sets the speech settings; call only inside a store commit. Blank text removes the key (and an
 * emptied extensions object); default lang/rate are omitted to keep the JSON minimal. Returns false
 * when nothing changes so callers can skip the commit.
 * @param {any} card
 * @param {SpeechValue | null} value
 * @returns {boolean}
 */
export function setSpeech(card, value) {
  const before = JSON.stringify(card.extensions?.[SPEECH] ?? null);
  if (!value || isBlank(value.text)) {
    if (!card.extensions?.[SPEECH]) return false;
    delete card.extensions[SPEECH];
    if (!Object.keys(card.extensions).length) delete card.extensions;
    return true;
  }
  assertInContract(value);
  /** @type {SpeechValue} */
  const next = { text: value.text };
  if (value.lang && value.lang !== SPEECH_DEFAULTS.lang) next.lang = value.lang;
  if (value.rate !== undefined && value.rate !== SPEECH_DEFAULTS.rate) next.rate = value.rate;
  if (JSON.stringify(next) === before) return false;
  card.extensions ||= {};
  card.extensions[SPEECH] = next;
  return true;
}
