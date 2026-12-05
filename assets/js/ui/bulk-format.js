import { t, getLocale } from '../i18n/index.js';
import { fontFamilies, textFields } from '../graph/card-typography.js';
import { BULK_LIMITS } from '../graph/bulk-format.js';
import { formatPropertyIcon } from './format-property-icons.js';
import { ICON_FILE_ACCEPT, readIconFile } from './icon-file.js';
import { stampTitleIcon } from '../common/title-icon.js';

/** @typedef {import('../graph/bulk-format.js').BulkFormatPatch} BulkFormatPatch */
/** @typedef {import('../graph/bulk-format.js').BulkFormatValues} BulkFormatValues */

// A colour input needs a concrete value when every selected note leaves the colour unset.
const COLOR_FALLBACK = { backgroundColor: '#ffffff', borderColor: '#000000', textColor: '#000000' };

const oneOr = (key, count) => (count === 1 ? key + 'One' : key);

function icon(key) {
  return formatPropertyIcon(key);
}

function group(iconKey, labelKey, scope) {
  const section = document.createElement('fieldset');
  section.className = 'inspector-config-group';
  const legend = document.createElement('legend');
  legend.insertAdjacentHTML('afterbegin', icon(iconKey));
  legend.append(document.createTextNode(t(labelKey)));
  section.append(legend);
  if (scope) section.append(scope);
  return section;
}

/**
 * Bulk Format form for two or more selected notes. Ports only: `current()` returns null or
 * `{ key, count, eligible, pinned, values }` (values use null for mixed), `onApply(patch)` resolves
 * `{ ok, error?: { key, params? } }`. Pending edits survive a locale change but not a new `key`.
 * @param {{ host: HTMLElement, current: () => null | { key: string, count: number, eligible: number, pinned: number, values: BulkFormatValues }, onApply: (patch: BulkFormatPatch) => Promise<{ ok: boolean, error?: { key: string, params?: Record<string, string> } }> }} ports
 */
export function createBulkFormat({ host, current, onApply }) {
  /** @type {Map<string, any>} property key (or `fontSize.<field>`) -> pending value */
  let pending = new Map();
  let renderedKey = null;
  let renderedLocale = null;
  let form = null;
  let applying = false;
  /** Re-shows a pending title icon value on the freshly built row (locale rebuild). */
  let showTitleIcon = null;

  const dirty = () => pending.size > 0;

  function buildPatch() {
    const patch = {};
    for (const [key, value] of pending) {
      if (key.startsWith('fontSize.')) {
        patch.fontSize ??= {};
        patch.fontSize[key.slice('fontSize.'.length)] = value;
      } else patch[key] = value;
    }
    return patch;
  }

  function row(property, labelKey, control, mixed, onReset, iconKey = property.split('.')[0]) {
    const wrap = document.createElement('div');
    wrap.className = 'bulk-format-row';
    const label = document.createElement('label');
    label.insertAdjacentHTML('afterbegin', icon(iconKey));
    label.append(document.createTextNode(t(labelKey)));
    label.append(control);
    wrap.append(label);
    if (mixed) {
      const badge = document.createElement('span');
      badge.className = 'bulk-format-mixed';
      badge.textContent = t('bulkFormatMixed');
      wrap.append(badge);
    }
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'bulk-format-reset';
    reset.textContent = '\u00d7';
    reset.setAttribute('aria-label', t('bulkFormatReset', { property: t(labelKey) }));
    reset.hidden = true;
    reset.addEventListener('click', () => {
      pending.delete(property);
      onReset();
      markRow(wrap, false);
      refresh();
      control.focus();
    });
    wrap.append(reset);
    return wrap;
  }

  function markRow(wrap, changed) {
    if (changed) wrap.dataset.changed = '';
    else delete wrap.dataset.changed;
    wrap.querySelector('.bulk-format-reset').hidden = !changed;
  }

  function colorRow(property, labelKey, values) {
    const input = document.createElement('input');
    input.type = 'color';
    input.name = property;
    const shown = values[property] ?? values.first[property] ?? '';
    const initial = (shown || COLOR_FALLBACK[property]).toLowerCase();
    input.value = initial;
    const wrap = row(property, labelKey, input, values[property] === null, () => {
      input.value = initial;
    });
    input.addEventListener('input', () => {
      // Picking the shown value again is not a change (unless the notes disagree on it).
      const changed = input.value.toLowerCase() !== initial || values[property] === null;
      if (changed) pending.set(property, input.value.toUpperCase());
      else pending.delete(property);
      markRow(wrap, changed);
      refresh();
    });
    return wrap;
  }

  function numberRow(property, labelKey, [min, max], shown, mixed, extraClass) {
    const input = document.createElement('input');
    input.type = 'number';
    input.name = property;
    input.min = String(min);
    input.max = String(max);
    // Stored sizes may be fractional (default title 14.5); an integer step would make them invalid.
    input.step = 'any';
    input.inputMode = 'decimal';
    input.value = shown === null ? '' : String(shown);
    const initial = input.value;
    const wrap = row(property, labelKey, input, mixed, () => {
      input.value = initial;
      input.setCustomValidity('');
    });
    if (extraClass) wrap.classList.add(extraClass);
    input.addEventListener('input', () => {
      const text = input.value.trim();
      if (text === '' || text === initial) {
        pending.delete(property);
        markRow(wrap, false);
      } else {
        pending.set(property, Number(text));
        markRow(wrap, true);
      }
      refresh();
    });
    return wrap;
  }

  function fontFamilyRow(values) {
    const select = document.createElement('select');
    select.name = 'fontFamily';
    if (values.fontFamily === null) select.append(new window.Option(t('bulkFormatKeep'), ''));
    for (const family of Object.keys(fontFamilies))
      select.append(new window.Option(t('font' + family), family));
    select.value = values.fontFamily ?? '';
    const initial = select.value;
    const wrap = row('fontFamily', 'fontFamily', select, values.fontFamily === null, () => {
      select.value = initial;
    });
    select.addEventListener('change', () => {
      if (select.value === initial) pending.delete('fontFamily');
      else pending.set('fontFamily', select.value);
      markRow(wrap, select.value !== initial);
      refresh();
    });
    return wrap;
  }

  function titleIconRow(values, snapshotEligible) {
    const initial = values.titleIcon;
    const choose = document.createElement('button');
    choose.type = 'button';
    choose.name = 'titleIcon';
    choose.className = 'title-icon-choose';
    choose.textContent = t('titleIconChoose');
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = ICON_FILE_ACCEPT;
    file.hidden = true;
    file.tabIndex = -1;
    const swatch = document.createElement('span');
    swatch.className = 'title-icon-swatch';
    swatch.setAttribute('role', 'img');
    const none = document.createElement('span');
    none.className = 'title-icon-none';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'title-icon-remove';
    remove.textContent = t('titleIconRemove');
    const error = document.createElement('p');
    error.className = 'title-icon-error';
    error.setAttribute('role', 'alert');
    error.hidden = true;
    const wrap = row(
      'titleIcon',
      'inspectorTitleIconSection',
      choose,
      initial === null,
      () => {
        show(initial);
        error.hidden = true;
      },
      'imageSettings',
    );
    wrap.classList.add('bulk-format-row-icon');
    // `shown`: a data URL, '' for none, null for mixed.
    function show(shown) {
      stampTitleIcon(swatch, shown || null);
      swatch.hidden = !shown;
      none.hidden = shown !== '';
      none.textContent = t('titleIconNone');
      swatch.setAttribute('aria-label', t('inspectorTitleIconSection'));
      remove.disabled = shown === '';
    }
    function set(next) {
      // Mixed (initial null) means any choice, including Remove, is a change.
      const changed = initial === null || (next !== initial && !(next === null && initial === ''));
      if (changed) pending.set('titleIcon', next);
      else pending.delete('titleIcon');
      show(next === null ? '' : next);
      markRow(wrap, changed);
      refresh();
    }
    showTitleIcon = (value) => {
      show(value === null ? '' : value);
      markRow(wrap, true);
    };
    show(initial);
    choose.addEventListener('click', () => file.click());
    remove.addEventListener('click', () => {
      error.hidden = true;
      set(null);
    });
    file.addEventListener('change', async () => {
      const [picked] = file.files;
      file.value = '';
      if (!picked) return;
      try {
        set(await readIconFile(picked));
        error.hidden = true;
      } catch (e) {
        error.textContent = t(e?.reason === 'tooLarge' ? 'titleIconTooLarge' : 'titleIconInvalid');
        error.hidden = false;
      }
    });
    // Stacked row: label, then state + Choose + Remove, with the reset last (like other rows).
    wrap.querySelector('label').htmlFor = choose.id = 'bulk-title-icon-choose';
    if (values.titleIconNotes === 0) {
      choose.disabled = remove.disabled = true;
      none.hidden = false;
    }
    wrap.append(
      swatch,
      none,
      ...wrap.querySelectorAll('.bulk-format-mixed'),
      choose,
      remove,
      wrap.querySelector('.bulk-format-reset'),
      file,
      error,
    );
    // Also covers a mixed selection: picture notes are skipped, so say so.
    if (values.titleIconNotes < snapshotEligible) {
      const note = document.createElement('p');
      note.className = 'bulk-format-hint';
      note.textContent = t('bulkTitleIconNoTitle');
      wrap.append(note);
    }
    return wrap;
  }

  function build(snapshot) {
    const { values } = snapshot;
    form = document.createElement('form');
    form.className = 'bulk-format';

    const scope = document.createElement('p');
    scope.className = 'bulk-format-scope';
    scope.setAttribute('role', 'status');
    scope.textContent =
      snapshot.eligible === 0
        ? t('bulkFormatAllPinned')
        : t(oneOr('bulkFormatHeading', snapshot.eligible), { count: snapshot.eligible }) +
          (snapshot.pinned > 0
            ? ' · ' +
              t(oneOr('bulkFormatPinnedSkipped', snapshot.pinned), { count: snapshot.pinned })
            : '');

    const surface = group('surfaceSettings', 'bulkFormatSurface');
    surface.append(
      colorRow('backgroundColor', 'backgroundColor', values),
      colorRow('borderColor', 'borderColor', values),
      numberRow(
        'borderWidth',
        'borderWidth',
        BULK_LIMITS.borderWidth,
        values.borderWidth,
        values.borderWidth === null,
      ),
    );

    const text = group('typography', 'bulkFormatText');
    const hint = document.createElement('p');
    hint.className = 'bulk-format-hint';
    hint.textContent = t('bulkFormatTextHint');
    const sizes = document.createElement('div');
    sizes.className = 'bulk-format-sizes';
    for (const field of textFields)
      sizes.append(
        numberRow(
          'fontSize.' + field,
          field,
          BULK_LIMITS.fontSize,
          values.fontSize[field],
          values.fontSize[field] === null,
        ),
      );
    const sizeHint = document.createElement('p');
    sizeHint.className = 'bulk-format-hint';
    sizeHint.textContent = t('bulkFormatFontSizeHint');
    text.append(
      hint,
      colorRow('textColor', 'textColor', values),
      fontFamilyRow(values),
      titleIconRow(values, snapshot.eligible),
      sizeHint,
      sizes,
    );

    const error = document.createElement('p');
    error.className = 'bulk-format-error';
    error.setAttribute('role', 'alert');
    error.hidden = true;

    const actions = document.createElement('div');
    actions.className = 'inspector-global-actions';
    const state = document.createElement('span');
    state.className = 'format-draft-status';
    state.setAttribute('role', 'status');
    const discard = document.createElement('button');
    discard.type = 'button';
    discard.className = 'bulk-format-discard';
    discard.textContent = t('discardChanges');
    discard.addEventListener('click', () => {
      reset();
      render(snapshot);
      focus();
    });
    const apply = document.createElement('button');
    apply.type = 'submit';
    apply.className = 'primary';
    apply.textContent = t('apply');
    actions.append(state, discard, apply);

    // With nothing to format, only the scope message and the disabled footer remain.
    if (snapshot.eligible === 0) form.append(scope, error, actions);
    else form.append(scope, surface, text, error, actions);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (applying || !dirty() || !form.checkValidity()) return;
      applying = true;
      refresh();
      let result;
      try {
        result = await onApply(buildPatch());
      } finally {
        applying = false;
      }
      if (result.ok) {
        pending = new Map();
        renderedKey = null;
        sync();
        focus();
      } else {
        error.textContent = t(result.error.key, result.error.params);
        error.hidden = false;
        refresh();
      }
    });
    form.addEventListener('input', () => {
      error.hidden = true;
    });
    return form;
  }

  function refresh() {
    if (!form) return;
    const snapshot = current();
    const apply = form.querySelector('button[type="submit"]');
    apply.disabled =
      applying || !snapshot || snapshot.eligible === 0 || !dirty() || !form.checkValidity();
    form.querySelector('.bulk-format-discard').disabled = !dirty();
    form.querySelector('.format-draft-status').textContent =
      snapshot?.eligible === 0 ? '' : t(dirty() ? 'editorUnsaved' : 'editorSaved');
    for (const input of form.elements) {
      if (input.type === 'number' && !input.validity.valid)
        input.setAttribute('aria-invalid', 'true');
      else if (input.type === 'number') input.removeAttribute('aria-invalid');
    }
    if (snapshot?.eligible === 0) for (const control of form.elements) control.disabled = true;
  }

  function render(snapshot) {
    host.replaceChildren(build(snapshot));
    renderedKey = snapshot.key;
    renderedLocale = getLocale();
    refresh();
  }

  function sync() {
    const snapshot = current();
    if (!snapshot) {
      host.replaceChildren();
      form = null;
      renderedKey = null;
      pending = new Map();
      return;
    }
    if (snapshot.key !== renderedKey) pending = new Map();
    else if (renderedLocale === getLocale()) return;
    render(snapshot);
    restorePending();
  }

  // After a locale rebuild, re-apply pending values to the fresh controls.
  function restorePending() {
    if (!form || pending.size === 0) return;
    for (const [key, value] of pending) {
      if (key === 'titleIcon') {
        showTitleIcon?.(value);
        continue;
      }
      const input = form.elements.namedItem(key);
      if (!input) continue;
      input.value = input.type === 'color' ? String(value).toLowerCase() : String(value);
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
    }
  }

  function reset() {
    pending = new Map();
  }

  function focus() {
    const first = form?.querySelector('input:not([disabled]), select:not([disabled])');
    first?.focus();
  }

  return { sync, dirty, reset, focus };
}
