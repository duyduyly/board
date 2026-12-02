/**
 * Header note search: an ARIA combobox whose focus stays in the input while a
 * results panel is open. DOM only; choosing a row is the card list's delegated
 * click (Enter forwards to `option.click()`), so this controller never selects.
 * @param {{
 *   root: HTMLElement,
 *   input: HTMLInputElement,
 *   trigger: HTMLButtonElement,
 *   panel: HTMLElement,
 *   list: HTMLElement,
 *   canOpen: () => boolean,
 *   onQuery: (value: string) => void
 * }} ports
 */
export function createNoteSearch({ root, input, trigger, panel, list, canOpen, onQuery }) {
  const NO_HIGHLIGHT = -1;
  let open = false;
  let opener = null;
  let activeIndex = NO_HIGHLIGHT;

  const options = () => list.querySelectorAll('[role="option"]');

  function setHighlight(index) {
    list.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
    activeIndex = index;
    const option = options()[index];
    if (!option) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    option.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }

  function onPointerDownOutside(event) {
    if (!root.contains(event.target)) close();
  }

  function openPanel(openedBy) {
    if (open) return true;
    if (!canOpen()) return false;
    open = true;
    opener = openedBy ?? null;
    root.classList.add('is-open');
    panel.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onPointerDownOutside, true);
    return true;
  }

  function isRestorable(element) {
    return (
      element &&
      element !== input &&
      element !== document.body &&
      element.isConnected &&
      element.getClientRects().length > 0
    );
  }

  function close({ restoreFocus = false } = {}) {
    if (!open) return;
    open = false;
    document.removeEventListener('pointerdown', onPointerDownOutside, true);
    root.classList.remove('is-open');
    panel.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    list.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
    activeIndex = NO_HIGHLIGHT;
    const target = opener;
    opener = null;
    if (restoreFocus) (isRestorable(target) ? target : input).focus();
  }

  function openAndFocus(openedBy) {
    if (!openPanel(openedBy)) return false;
    if (document.activeElement !== input) {
      input.focus();
      input.select();
    }
    return true;
  }

  function moveHighlight(step) {
    const count = options().length;
    if (!count) return;
    setHighlight(Math.min(Math.max(activeIndex + step, 0), count - 1));
  }

  input.addEventListener('input', () => {
    activeIndex = NO_HIGHLIGHT;
    onQuery(input.value);
    if (!openPanel(null)) return;
    setHighlight(input.value && options().length ? 0 : NO_HIGHLIGHT);
  });

  input.addEventListener('click', () => {
    openPanel(null);
  });

  input.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      openPanel(null);
      input.select();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!openPanel(null)) return;
      moveHighlight(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter') {
      const option = open && options()[activeIndex];
      if (!option) return;
      event.preventDefault();
      option.click();
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
    } else if (event.key === 'Escape') {
      // Closed panel: the native search field would clear the query and `input` would reopen the panel.
      event.preventDefault();
    }
  });

  root.addEventListener('focusout', (event) => {
    if (!root.contains(event.relatedTarget)) close();
  });

  // Keeps focus in the input while a row or the panel chrome is pressed.
  panel.addEventListener('mousedown', (event) => event.preventDefault());

  return {
    open(openedBy) {
      return openAndFocus(openedBy);
    },
    close,
    toggle() {
      if (open) close({ restoreFocus: true });
      else openAndFocus(trigger);
    },
    clear() {
      input.value = '';
      onQuery('');
      close();
    },
    sync() {
      if (!open) return;
      const count = options().length;
      setHighlight(activeIndex >= count ? count - 1 : activeIndex);
    },
    get isOpen() {
      return open;
    },
  };
}
