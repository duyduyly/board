import { query as $ } from '../common/dom.js';
import { escapeHTML as esc } from '../common/html.js';
import { t } from '../i18n/index.js';
const TOAST_MS = 5000;
const TOAST_MAX_MS = 10000;
const TOAST_FREE_CHARS = 80;
const TOAST_MS_PER_EXTRA_CHAR = 60;
// Reading time grows with the message: 5 s up to 80 characters, +60 ms per extra character, capped at 10 s.
export function toastDuration(text) {
  const extra = Math.max(0, text.length - TOAST_FREE_CHARS);
  return Math.min(TOAST_MAX_MS, TOAST_MS + extra * TOAST_MS_PER_EXTRA_CHAR);
}
// Toast options that append the "unknown status reset" notice to the action's own toast.
export const statusResetNotice = (count) =>
  count
    ? {
        detail: count === 1 ? 'statusUnknownResetOne' : 'statusUnknownReset',
        detailParams: { count },
      }
    : {};
export function createFeedback() {
  let modalState = null,
    toastTimer = null;
  function toast(
    key,
    { position = 'bottom', detail = null, detailParams = {}, params = {}, duration = null } = {},
  ) {
    clearTimeout(toastTimer);
    const text = t(key, params) + (detail ? ' ' + t(detail, detailParams) : '');
    $('#toast').textContent = text;
    $('#toast').dataset.position = position;
    $('#toast').hidden = false;
    toastTimer = setTimeout(() => ($('#toast').hidden = true), duration ?? toastDuration(text));
  }
  // Hides the toast only while it still shows that message (a newer toast stays).
  function dismissToast(key) {
    const el = $('#toast');
    if (el.hidden || el.textContent !== t(key)) return;
    clearTimeout(toastTimer);
    el.hidden = true;
  }
  function dialog(titleKey, body, buttons) {
    if (modalState) throw Error('dialog already open');
    return new Promise((resolve) => {
      modalState = { titleKey, body, buttons, resolve };
      renderModal();
      $('#modal').showModal();
    });
  }
  function renderModal() {
    if (!modalState) return;
    const { titleKey, body, buttons } = modalState;
    $('#modal').setAttribute('aria-label', t(titleKey));
    $('#modal-content').innerHTML =
      '<div class="modal-inner"><h2>' +
      esc(t(titleKey)) +
      '</h2><div class="modal-body"></div><div class="modal-actions"></div></div>';
    const result = body();
    const host = $('.modal-body');
    if (typeof result === 'string') host.innerHTML = result;
    else host.append(result);
    for (const [key, value, primary = false, disabled = false] of buttons) {
      const b = document.createElement('button');
      b.textContent = t(key);
      b.disabled = typeof disabled === 'function' ? disabled() : disabled;
      b.className = primary ? 'primary' : '';
      b.dataset.choice = value;
      b.onclick = () => finishDialog(value);
      $('.modal-actions').append(b);
    }
  }
  function finishDialog(value) {
    const state = modalState;
    if (!state) return;
    modalState = null;
    $('#modal').close();
    state.resolve(value);
  }
  $('#modal').addEventListener('cancel', (e) => {
    e.preventDefault();
    finishDialog('cancel');
  });
  async function showMessage(titleKey, message) {
    if (modalState) return;
    return dialog(titleKey, () => '<pre>' + esc(message()) + '</pre>', [['close', 'cancel']]);
  }

  return {
    toast,
    dismissToast,
    dialog,
    renderModal,
    finishDialog,
    showMessage,
    get state() {
      return modalState;
    },
  };
}
