import {
  STATUS_COLORS,
  STATUS_LIMITS,
  DEFAULT_STATUS,
  isBuiltinStatus,
} from '../graph/card-status.js';
import {
  addStatus,
  deleteStatus,
  moveStatus,
  recolorStatus,
  renameStatus,
  statusDraft,
  statusDraftChanged,
  statusDraftIssues,
  statusUsage,
} from '../graph/status-list.js';
import { escapeHTML } from '../common/html.js';
import { t } from '../i18n/index.js';

const SAVE = 'save-statuses';
const DELETE = 'delete-status';
const CONFIRM_DELETE = 'confirm-delete';
const colorKey = (color) => 'statusColor' + color[0].toUpperCase() + color.slice(1);

function button(className, text, label) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = text;
  b.setAttribute('aria-label', label);
  b.title = label;
  return b;
}

/** "3 notes use it" / "1 group uses it"; empty when nothing uses the status. */
function usageText({ cards, groups }) {
  const parts = [];
  if (cards)
    parts.push(t(cards === 1 ? 'statusEditorUsageOne' : 'statusEditorUsage', { count: cards }));
  if (groups)
    parts.push(
      t(groups === 1 ? 'statusEditorUsageGroupsOne' : 'statusEditorUsageGroups', { count: groups }),
    );
  return parts.join(' · ');
}

/**
 * Dialog that edits the project status list as a draft. The caller commits once through onApply.
 * `finish` closes the open dialog with a choice, `rerender` re-runs the dialog body.
 */
export function createStatusEditor({
  dialog,
  finish,
  rerender,
  project,
  builtinLabel,
  newId,
  onApply,
}) {
  const labels = { builtinLabel };

  async function editStatuses() {
    const original = project();
    let draft = statusDraft(original);
    let pendingDelete = null;
    // Selector of the control to focus once the next body is on screen.
    let focus = '.status-editor-name';
    const nameOf = (item) => item.label ?? builtinLabel(item.id);
    // Control that last had focus inside the list, so a cancelled guard can give it back.
    let lastFocus = null;
    const shown = (item) => nameOf(item).trim() || t('statusEditorNewName');
    const rowSelector = (id) => `.status-editor-row[data-status-id="${CSS.escape(id)}"]`;
    const issues = () => statusDraftIssues(draft, labels);
    const blocked = () => issues().length > 0 || !statusDraftChanged(original, draft, labels);

    function focusNow() {
      const target =
        document.querySelector('#modal ' + focus) ||
        document.querySelector('#modal .status-editor-name');
      target?.focus({ preventScroll: false });
    }
    function redraw(nextFocus) {
      focus = nextFocus;
      rerender();
      focusNow();
    }
    function focusAfterRemoval(index) {
      const next = draft.items[index];
      return next ? `${rowSelector(next.id)} .status-editor-name` : '.status-editor-add';
    }

    // First "Status N" not taken yet, so repeated Add never creates a duplicate name.
    function freeName() {
      const taken = new Set(draft.items.map((x) => nameOf(x).trim().toLowerCase()));
      let position = draft.items.length + 1;
      while (taken.has(t('statusEditorNewNameN', { position }).toLowerCase())) position += 1;
      return t('statusEditorNewNameN', { position });
    }

    function remove(id, replacement) {
      const index = draft.items.findIndex((x) => x.id === id);
      draft = deleteStatus(draft, id, replacement);
      return index;
    }

    function row(item, index, usage, mutable) {
      const li = document.createElement('li');
      li.className = 'status-editor-row';
      li.dataset.statusId = item.id;

      const name = document.createElement('input');
      name.type = 'text';
      name.className = 'status-editor-name';
      name.value = nameOf(item);
      name.maxLength = STATUS_LIMITS.label;
      name.autocomplete = 'off';
      name.setAttribute('aria-label', t('statusEditorNameFor', { position: index + 1 }));
      name.oninput = () => {
        draft = renameStatus(draft, item.id, name.value);
        syncColor();
        refresh();
      };
      name.onkeydown = (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        document.querySelector(`[data-choice=${SAVE}]`)?.click();
      };

      const color = document.createElement('button');
      color.type = 'button';
      color.className = 'status-editor-color';
      color.setAttribute('aria-haspopup', 'true');
      color.setAttribute('aria-expanded', 'false');
      const chipText = document.createElement('span');
      chipText.className = 'status-editor-chip-text';
      color.append(chipText);
      const swatchStyle = (el, key) => {
        el.style.setProperty('--swatch', `var(--status-${key}-bg)`);
        el.style.setProperty('--swatch-ink', `var(--status-${key}-ink)`);
      };
      color.style.setProperty(
        '--chip-icon',
        `url('../images/icons/${isBuiltinStatus(item.id) ? 'status-' + item.id : 'status-custom'}.svg')`,
      );
      const syncColor = () => {
        const current = draft.items[index];
        const name = t(colorKey(current.color));
        swatchStyle(color, current.color);
        chipText.textContent = shown(current);
        color.dataset.statusColor = current.color;
        color.title = name;
        color.setAttribute(
          'aria-label',
          `${t('statusEditorColorFor', { status: shown(current) })}: ${name}`,
        );
      };
      syncColor();
      const closeSwatches = () => {
        li.querySelector('.status-editor-swatches')?.remove();
        color.setAttribute('aria-expanded', 'false');
      };
      const pick = (key) => {
        draft = recolorStatus(draft, item.id, key);
        syncColor();
        closeSwatches();
        color.focus();
        refresh();
      };
      const openSwatches = () => {
        document
          .querySelectorAll('#modal .status-editor-swatches')
          .forEach((open) => open.closest('li')?.querySelector('.status-editor-color')?.click());
        const group = document.createElement('div');
        group.className = 'status-editor-swatches';
        group.setAttribute('role', 'radiogroup');
        group.setAttribute(
          'aria-label',
          t('statusEditorColorFor', { status: shown(draft.items[index]) }),
        );
        const chosen = draft.items[index].color;
        const swatches = STATUS_COLORS.map((key) => {
          const swatch = document.createElement('button');
          swatch.type = 'button';
          swatch.className = 'status-editor-swatch';
          swatch.dataset.statusColor = key;
          swatch.setAttribute('role', 'radio');
          swatch.setAttribute('aria-checked', String(key === chosen));
          swatch.setAttribute('aria-label', t(colorKey(key)));
          swatch.title = t(colorKey(key));
          swatch.tabIndex = key === chosen ? 0 : -1;
          swatchStyle(swatch, key);
          swatch.onclick = () => pick(key);
          return swatch;
        });
        group.onkeydown = (event) => {
          if (event.key === 'Escape') {
            // Close only the grid; the dialog's own Escape guard must not run.
            event.preventDefault();
            event.stopPropagation();
            closeSwatches();
            color.focus();
            return;
          }
          const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
          const at = swatches.indexOf(document.activeElement);
          const target = step ? at + step : { Home: 0, End: swatches.length - 1 }[event.key];
          if (target === undefined) return;
          event.preventDefault();
          const next = swatches[(target + swatches.length) % swatches.length];
          swatches.forEach((x) => (x.tabIndex = x === next ? 0 : -1));
          next.focus();
        };
        group.append(...swatches);
        li.append(group);
        color.setAttribute('aria-expanded', 'true');
        swatches.find((x) => x.tabIndex === 0).focus();
      };
      color.onclick = () => {
        if (color.getAttribute('aria-expanded') === 'true') closeSwatches();
        else openSwatches();
      };
      color.onkeydown = (event) => {
        if (event.key !== 'Escape' || color.getAttribute('aria-expanded') !== 'true') return;
        event.preventDefault();
        event.stopPropagation();
        closeSwatches();
      };

      const use = document.createElement('span');
      use.className = 'status-editor-usage';
      use.textContent = [mutable ? '' : t('statusEditorDefaultTag'), usageText(usage)]
        .filter(Boolean)
        .join(' · ');

      const up = button('status-editor-up', '', t('statusEditorMoveUp', { status: shown(item) }));
      const down = button(
        'status-editor-down',
        '',
        t('statusEditorMoveDown', { status: shown(item) }),
      );
      up.disabled = index === 0;
      down.disabled = index === draft.items.length - 1;
      const move = (delta, self, other) => {
        draft = moveStatus(draft, item.id, delta);
        // At either end the pressed button turns off, so keep focus on its sibling.
        const target = index + delta;
        const atEnd = delta < 0 ? target === 0 : target === draft.items.length - 1;
        redraw(`${rowSelector(item.id)} .${atEnd ? other : self}`);
      };
      up.onclick = () => move(-1, 'status-editor-up', 'status-editor-down');
      down.onclick = () => move(1, 'status-editor-down', 'status-editor-up');

      const del = button(
        'status-editor-delete',
        '',
        t('statusEditorDelete', { status: shown(item) }),
      );
      if (!mutable) {
        del.setAttribute('aria-disabled', 'true');
        del.title = t('statusEditorDefaultLocked');
        del.setAttribute('aria-description', t('statusEditorDefaultLocked'));
        // The reason shows inside the dialog: a toast would render under the modal.
        del.onclick = () => {
          if (errorBox) errorBox.textContent = t('statusEditorDefaultLocked');
        };
      } else {
        del.onclick = () => {
          if (usage.cards || usage.groups) {
            pendingDelete = item.id;
            finish(DELETE);
            return;
          }
          const removed = remove(item.id, DEFAULT_STATUS);
          redraw(focusAfterRemoval(removed));
        };
      }

      li.append(color, name, up, down, del, use);
      return li;
    }

    let errorBox = null;
    function refresh() {
      const save = document.querySelector(`[data-choice=${SAVE}]`);
      if (save) save.disabled = blocked();
      const found = issues();
      document.querySelectorAll('.status-editor-name').forEach((input, i) => {
        if (found.some((issue) => issue.index === i)) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
      });
      if (!errorBox) return;
      const first = found.find((issue) => issue.code !== 'statusLimit');
      errorBox.textContent = !first
        ? ''
        : first.code === 'statusNameRequired'
          ? t('statusEditorNameRequired', { position: first.index + 1 })
          : t('statusEditorNameDuplicate', { name: first.name });
    }

    function body() {
      const host = document.createElement('div');
      host.className = 'status-editor';
      const hint = document.createElement('p');
      hint.className = 'status-editor-hint';
      hint.textContent = t('statusEditorHint');
      const list = document.createElement('ul');
      list.className = 'status-editor-list';
      const usage = statusUsage(original, draft);
      draft.items.forEach((item, index) =>
        list.append(row(item, index, usage.get(item.id), item.id !== DEFAULT_STATUS)),
      );
      const full = draft.items.length >= STATUS_LIMITS.count;
      const add = button('status-editor-add', t('statusEditorAdd'), t('statusEditorAdd'));
      add.removeAttribute('title');
      add.disabled = full;
      add.onclick = () => {
        const used = new Set(draft.items.map((x) => x.color));
        const id = newId('status');
        draft = addStatus(draft, {
          id,
          label: freeName(),
          color: STATUS_COLORS.find((c) => !used.has(c)) ?? STATUS_COLORS[0],
        });
        redraw(`${rowSelector(id)} .status-editor-name`);
        document.querySelector(`${rowSelector(id)} .status-editor-name`)?.select();
      };
      host.addEventListener('focusin', (event) => {
        const control = event.target.closest('button, input');
        const owner = control?.closest('.status-editor-row');
        if (!control) return;
        // A swatch disappears with its grid, so its trigger stands in for it.
        const cls = control.closest('.status-editor-swatches')
          ? 'status-editor-color'
          : control.className.split(' ')[0];
        lastFocus = owner ? `${rowSelector(owner.dataset.statusId)} .${cls}` : '.status-editor-add';
      });
      host.append(hint, list, add);
      if (full) {
        const limit = document.createElement('p');
        limit.className = 'status-editor-hint';
        limit.textContent = t('statusEditorLimit', { max: STATUS_LIMITS.count });
        add.setAttribute('aria-describedby', (limit.id = 'status-editor-limit'));
        host.append(limit);
      }
      errorBox = document.createElement('p');
      errorBox.className = 'status-editor-error';
      errorBox.setAttribute('role', 'alert');
      host.append(errorBox);
      refresh();
      // The scrollable body can take default focus; move it once the dialog is open (see group-editor).
      Promise.resolve().then(focusNow);
      return host;
    }

    // The title takes the status name, which dialog() cannot pass to t().
    function confirmBody(item, usage, state) {
      const host = document.createElement('div');
      host.className = 'status-editor-confirm';
      const title = document.querySelector('#modal-content h2');
      const heading = t('statusDeleteTitle', { status: shown(item) });
      if (title) title.textContent = heading;
      document.querySelector('#modal')?.setAttribute('aria-label', heading);
      const text = document.createElement('p');
      text.textContent = t(usage.cards === 1 ? 'statusDeleteBodyOne' : 'statusDeleteBody', {
        count: usage.cards,
      });
      host.append(text);
      if (usage.groups) {
        const groups = document.createElement('p');
        groups.textContent = t(
          usage.groups === 1 ? 'statusDeleteGroupsOne' : 'statusDeleteGroups',
          {
            count: usage.groups,
          },
        );
        host.append(groups);
      }
      const label = document.createElement('label');
      label.htmlFor = 'status-delete-replacement';
      label.textContent = t('statusDeleteReplacement');
      const select = document.createElement('select');
      select.id = 'status-delete-replacement';
      for (const other of draft.items.filter((x) => x.id !== item.id)) {
        const option = document.createElement('option');
        option.value = other.id;
        option.textContent = shown(other);
        option.selected = other.id === state.replacement;
        select.append(option);
      }
      select.onchange = () => (state.replacement = select.value);
      const field = document.createElement('div');
      field.className = 'status-editor-replacement';
      field.append(label, select);
      host.append(field);
      Promise.resolve().then(() => select.focus());
      return host;
    }

    async function confirmDelete(id) {
      const item = draft.items.find((x) => x.id === id);
      const usage = statusUsage(original, draft).get(id);
      const state = { replacement: DEFAULT_STATUS };
      const choice = await dialog('statusEditorTitle', () => confirmBody(item, usage, state), [
        ['cancel', 'cancel'],
        ['statusDeleteConfirm', CONFIRM_DELETE, true],
      ]);
      if (choice !== CONFIRM_DELETE) return `${rowSelector(id)} .status-editor-delete`;
      return focusAfterRemoval(remove(id, state.replacement));
    }

    async function discardAllowed() {
      const choice = await dialog('draftTitle', () => '<p>' + escapeHTML(t('draftBody')) + '</p>', [
        ['cancel', 'cancel'],
        ['discard', 'discard'],
      ]);
      return choice === 'discard';
    }

    for (;;) {
      const choice = await dialog('statusEditorTitle', body, [
        ['cancel', 'cancel'],
        ['statusEditorSave', SAVE, true, blocked],
      ]);
      if (choice === SAVE) {
        if (project() !== original) return false;
        onApply(draft);
        return true;
      }
      if (choice === DELETE) {
        focus = await confirmDelete(pendingDelete);
        continue;
      }
      if (!statusDraftChanged(original, draft, labels) || (await discardAllowed())) return false;
      focus = lastFocus ?? '.status-editor-name';
    }
  }

  return { editStatuses };
}
