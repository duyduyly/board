/**
 * Shows (or clears) a card title icon on an element; the CSS rule reads `--title-icon`.
 * @param {HTMLElement} el @param {string | null} src
 */
export function stampTitleIcon(el, src) {
  if (!src) {
    delete el.dataset.titleIcon;
    el.style.removeProperty('--title-icon');
    return;
  }
  el.dataset.titleIcon = '';
  el.style.setProperty('--title-icon', `url("${src}")`);
}
