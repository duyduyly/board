import { dialogSurface, anchorDialog } from './dialog-surface.js';
import { t, statusLabel } from '../i18n/index.js';
import { statusSet } from '../graph/card-status.js';

export const STATUS_AUTO = 'auto';

/**
 * One shared status menu for every note chip. `target` is an opaque value handed back to the
 * ports. `current(target)` returns `{ value, derived? }` (the status shown, plus the derived status
 * that an Auto option would give) or null when it may not change; a plain string means `{ value }`.
 * `onApply(target, value)` commits and returns whether it did. `statuses()` returns the project status
 * list `[{ id, label?, color }]` and is read on every show (defaults to the built-in list). The
 * trailing "Edit status list" item is rendered only when `onEditList(target)` is provided.
 * @param {{ current: (target: unknown) => ({ value: string, derived?: string } | string | null), onApply: (target: unknown, value: string) => boolean, fallback: (target: unknown) => HTMLElement | null | undefined, statuses?: () => { id: string, label?: string, color?: string }[], onEditList?: (target: unknown) => void }} ports
 */
export function createCardStatusPopover({
  current,
  onApply,
  fallback,
  statuses = () => statusSet(null).items,
  onEditList,
}) {
  const element = document.createElement('dialog');
  element.className = 'card-status-popover';
  element.id = 'card-status-popover';
  const menu = document.createElement('div');
  menu.setAttribute('role', 'menu');
  menu.className = 'card-status-menu';
  /** @param {string} value @param {string} [color] @param {string} [label] */
  const makeOption = (value, color, label) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'card-status-option';
    option.dataset.status = value;
    if (color) option.dataset.statusColor = color;
    option.setAttribute('role', 'menuitemradio');
    option.innerHTML = '<span class="card-status-option-label"></span>';
    option.querySelector('.card-status-option-label').textContent = statusLabel(value, label);
    return option;
  };
  // Auto is only in the menu while the note has a derived status to follow.
  const autoOption = makeOption(STATUS_AUTO);
  const separator = document.createElement('div');
  separator.className = 'card-status-separator';
  separator.setAttribute('role', 'separator');
  const editItem = document.createElement('button');
  editItem.type = 'button';
  editItem.className = 'card-status-edit';
  editItem.setAttribute('role', 'menuitem');
  editItem.tabIndex = -1;
  editItem.innerHTML = '<span class="card-status-edit-label"></span>';
  /** @type {HTMLButtonElement[]} */
  let options = [];
  /** @type {{ id: string, label?: string }[]} */
  let items = [];
  element.append(menu);
  document.body.append(element);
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
    return [...menu.querySelectorAll('button')];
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
    if (e.target.closest('.card-status-edit')) {
      const edited = target;
      close();
      onEditList?.(edited);
      return;
    }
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
    for (const option of options) {
      const entry = items.find((item) => item.id === option.dataset.status);
      option.querySelector('.card-status-option-label').textContent = statusLabel(
        option.dataset.status,
        entry?.label,
      );
    }
    autoOption.querySelector('.card-status-option-label').textContent = t('statusAutoOption', {
      status: derived ? statusLabel(derived, items.find((item) => item.id === derived)?.label) : '',
    });
    editItem.querySelector('.card-status-edit-label').textContent = t('statusEditList');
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
      items = statuses();
      options = items.map((item) => makeOption(item.id, item.color, item.label));
      menu.replaceChildren(
        ...(derived === undefined ? [] : [autoOption]),
        ...options,
        ...(onEditList ? [separator, editItem] : []),
      );
      syncLocale();
      for (const option of [autoOption, ...options]) {
        const selected = option.dataset.status === status;
        option.dataset.current = status;
        option.setAttribute('aria-checked', String(selected));
        option.tabIndex = selected ? 0 : -1;
      }
      surface.show([autoOption, ...options].find((option) => option.dataset.status === status));
      anchorDialog(element, anchor);
    },
  };
}
