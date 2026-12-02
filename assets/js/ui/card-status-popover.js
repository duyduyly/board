import { dialogSurface, anchorDialog } from './dialog-surface.js';
import { t, statusLabel } from '../i18n/index.js';
import { STATUS_VALUES } from '../graph/card-status.js';

export const STATUS_AUTO = 'auto';

/**
 * One shared status menu for every note chip. `target` is an opaque value handed back to the
 * ports. `current(target)` returns `{ value, derived? }` (the status shown, plus the derived status
 * that an Auto option would give) or null when it may not change; a plain string means `{ value }`.
 * `onApply(target, value)` commits and returns whether it did.
 * @param {{ current: (target: unknown) => ({ value: string, derived?: string } | string | null), onApply: (target: unknown, value: string) => boolean, fallback: (target: unknown) => HTMLElement | null | undefined }} ports
 */
export function createCardStatusPopover({ current, onApply, fallback }) {
  const element = document.createElement('dialog');
  element.className = 'card-status-popover';
  element.id = 'card-status-popover';
  const menu = document.createElement('div');
  menu.setAttribute('role', 'menu');
  menu.className = 'card-status-menu';
  const options = [STATUS_AUTO, ...STATUS_VALUES].map((value) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'card-status-option';
    option.dataset.status = value;
    option.setAttribute('role', 'menuitemradio');
    option.innerHTML = '<span class="card-status-option-label"></span>';
    menu.append(option);
    return option;
  });
  element.append(menu);
  document.body.append(element);
  // Auto is only in the menu while the note has a derived status to follow.
  const autoOption = options[0];
  autoOption.remove();
  let target = null;
  let derived;
  const surface = dialogSurface(element, {
    onRequestClose: () => close(),
    fallback: () => fallback(target),
  });
  function close() {
    surface.close();
    target = null;
  }
  function visibleOptions() {
    return options.filter((option) => option.isConnected);
  }
  function focusOption(index) {
    const visible = visibleOptions();
    visible[(index + visible.length) % visible.length].focus({ preventScroll: true });
  }
  function choose(option) {
    // Apply before closing: the commit re-renders the chip, so focus must return to the new one.
    if (option.dataset.status !== option.dataset.current) onApply(target, option.dataset.status);
    close();
  }
  menu.addEventListener('click', (e) => {
    const option = e.target.closest('.card-status-option');
    if (option) choose(option);
  });
  menu.addEventListener('keydown', (e) => {
    const visible = visibleOptions();
    const index = visible.indexOf(document.activeElement);
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      focusOption(index + step);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      focusOption(e.key === 'Home' ? 0 : visible.length - 1);
    }
  });
  // The menu is anchored to a card that moves with pan/zoom/resize, so any viewport change closes it.
  window.addEventListener('resize', () => element.open && close());
  function syncLocale() {
    element.setAttribute('aria-label', t('statusChange'));
    menu.setAttribute('aria-label', t('statusChange'));
    for (const option of options)
      option.querySelector('.card-status-option-label').textContent =
        option === autoOption
          ? t('statusAutoOption', { status: derived ? statusLabel(derived) : '' })
          : statusLabel(option.dataset.status);
  }
  syncLocale();
  return {
    get open() {
      return element.open;
    },
    syncLocale,
    show(nextTarget, anchor) {
      if (element.open) return;
      const state = current(nextTarget);
      if (!state) return;
      const { value: status, derived: nextDerived } =
        typeof state === 'string' ? { value: state, derived: undefined } : state;
      target = nextTarget;
      derived = nextDerived;
      if (derived === undefined) autoOption.remove();
      else menu.prepend(autoOption);
      syncLocale();
      for (const option of options) {
        const selected = option.dataset.status === status;
        option.dataset.current = status;
        option.setAttribute('aria-checked', String(selected));
        option.tabIndex = selected ? 0 : -1;
      }
      surface.show(options.find((option) => option.dataset.status === status));
      anchorDialog(element, anchor);
    },
  };
}
