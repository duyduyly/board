import { dialogSurface, anchorDialog } from './dialog-surface.js';
import { t, getLocale } from '../i18n/index.js';
import { SPEECH_LANGS, SPEECH_DEFAULTS, SPEECH_LIMITS } from '../graph/card-speech.js';

const LANG_LABEL_KEYS = { 'en-US': 'speechLangUS', 'en-GB': 'speechLangGB' };

/**
 * Popover editor for a note's pronunciation (text, accent, speed). Ports only: `current(id)` returns
 * the stored speech view or null, `onApply(id, value | null)` returns true when committed (null means
 * remove), `onPreview({ text, lang, rate })` plays without committing, `onStopPreview()` stops it (the host
 * reports the playing state back through `setPreviewing`), `fallback(id)` returns focus.
 */
export function createCardSpeechEditor({ current, onApply, onPreview, onStopPreview, fallback }) {
  const element = document.createElement('dialog');
  element.className = 'card-date-editor card-overview-editor card-speech-editor';
  element.id = 'card-speech-editor';
  element.innerHTML =
    '<form><div class="date-editor-heading"><h2></h2></div>' +
    `<label for="card-speech-text" data-speech-label="text"></label><textarea id="card-speech-text" rows="3" maxlength="${SPEECH_LIMITS.text}" aria-describedby="card-speech-hint"></textarea>` +
    '<p class="date-editor-help" id="card-speech-hint"></p>' +
    '<label for="card-speech-lang" data-speech-label="lang"></label><select id="card-speech-lang"></select>' +
    `<label for="card-speech-rate" data-speech-label="rate"></label><input id="card-speech-rate" type="number" min="${SPEECH_LIMITS.rateMin}" max="${SPEECH_LIMITS.rateMax}" step="${SPEECH_LIMITS.rateStep}" required>` +
    '<p class="date-editor-error" role="alert" hidden></p>' +
    '<div class="date-editor-actions"><button type="button" data-speech-preview></button><button type="button" data-speech-cancel></button><button type="submit" class="primary" data-speech-apply></button></div></form>';
  document.body.append(element);
  const text = element.querySelector('textarea'),
    lang = element.querySelector('select'),
    rate = element.querySelector('input'),
    error = element.querySelector('.date-editor-error');
  for (const value of SPEECH_LANGS) {
    const option = document.createElement('option');
    option.value = value;
    lang.append(option);
  }
  let id = null,
    initial = null,
    renderedLocale = null,
    previewing = false,
    explicitClose = false;
  const surface = dialogSurface(element, {
    // An outside click must not discard typed work; Escape and Cancel are the explicit discards.
    onRequestClose: () => {
      const explicit = explicitClose;
      explicitClose = false;
      if (!explicit && isDirty()) text.focus();
      else close();
    },
    fallback: () => fallback(id),
  });
  const isDirty = () => {
    const now = read();
    return (
      now.text !== initial.text ||
      now.lang !== initial.lang ||
      !(now.rate === initial.rate) ||
      rate.validity.badInput
    );
  };
  const markExplicit = (e) => {
    if (e.type === 'cancel' || e.key === 'Escape') explicitClose = true;
  };
  element.addEventListener('keydown', markExplicit, true);
  element.addEventListener('cancel', markExplicit, true);
  const read = () => ({ text: text.value, lang: lang.value, rate: Number(rate.value) });
  const preview = element.querySelector('[data-speech-preview]');
  // The visible text is the accessible name, so it alone carries the state (no aria-pressed).
  function paintPreview() {
    preview.textContent = t(previewing ? 'speechStop' : 'speechPreview');
  }
  function close() {
    if (previewing) onStopPreview();
    surface.close();
    id = null;
    error.hidden = true;
  }
  function syncLocale() {
    if (renderedLocale === getLocale()) return;
    renderedLocale = getLocale();
    element.querySelector('h2').textContent = t('speechSettings');
    element.querySelector('[data-speech-label="text"]').textContent = t('speechText');
    element.querySelector('[data-speech-label="lang"]').textContent = t('speechLang');
    element.querySelector('[data-speech-label="rate"]').textContent = t('speechRateRange');
    element.querySelector('.date-editor-help').textContent = t('speechTextHint');
    for (const option of lang.options) option.textContent = t(LANG_LABEL_KEYS[option.value]);
    paintPreview();
    element.querySelector('[data-speech-cancel]').textContent = t('cancel');
    element.querySelector('[data-speech-apply]').textContent = t('apply');
    error.textContent = t('speechApplyFailed');
  }
  element.querySelector('[data-speech-cancel]').onclick = close;
  preview.onclick = () => {
    if (previewing) return onStopPreview();
    if (!rate.reportValidity()) return;
    onPreview(read());
  };
  element.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    if (!rate.reportValidity()) return;
    const value = read();
    if (onApply(id, value.text.trim() ? value : null)) close();
    else error.hidden = false;
  };
  syncLocale();
  return {
    get open() {
      return element.open;
    },
    get dirty() {
      return element.open && isDirty();
    },
    syncLocale,
    setPreviewing(on) {
      if (previewing === on) return;
      previewing = on;
      paintPreview();
    },
    show(cardId, anchor) {
      if (element.open) return;
      const stored = current(cardId);
      id = cardId;
      initial = { ...SPEECH_DEFAULTS, text: '', ...stored };
      text.value = initial.text;
      lang.value = initial.lang;
      rate.value = String(initial.rate);
      error.hidden = true;
      syncLocale();
      surface.show(text);
      anchorDialog(element, anchor);
    },
  };
}
