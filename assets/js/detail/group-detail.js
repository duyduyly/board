import { t } from '../i18n/index.js';
import { escapeHTML as esc } from '../common/html.js';
import { dialogSurface } from '../ui/dialog-surface.js';
import { DOCUMENT } from '../graph/html-document.js';
import { IMAGE_NAMESPACE } from './attachments.js';
import { renderHTMLDocument } from './html-content.js';
import { mountBlockEditor } from './block-editor.js';

const EMPTY_DOCUMENT = () => ({ version: 1, format: 'html-bs5', components: [] });
const REMOTE_IMAGE = /^https?:/i;

/** Whether the document draws an image from the web, which stays off until the user allows it. */
function hasRemoteImage(/** @type {any} */ doc) {
  const visit = (/** @type {any[]} */ nodes) =>
    nodes.some(
      (node) =>
        typeof node !== 'string' &&
        ((node.tag === 'img' && REMOTE_IMAGE.test(node.attributes?.src || '')) ||
          visit(node.children || [])),
    );
  return visit(doc.components || []);
}

/**
 * Detail of a Timeline group node: the same reading view and block editor a note uses, over the
 * group's own `document` and `images`. The group is read from committed snapshots; the draft lives
 * here until Apply hands it to `onApply` as one commit (one Undo step).
 * @param {{
 *   dialog: HTMLDialogElement,
 *   group: (id: string) => any,
 *   onApply: (id: string, values: { document: any, images: Record<string, any> }) => boolean,
 *   confirmDraft: () => Promise<'cancel' | 'discard' | 'apply'>,
 *   fallback: () => HTMLElement | null,
 *   announce: (key: string) => void,
 * }} ports
 */
export function createGroupDetail({ dialog, group, onApply, confirmDraft, fallback, announce }) {
  const titleEl = /** @type {HTMLElement} */ (dialog.querySelector('[data-group-detail=title]'));
  const tabsEl = /** @type {HTMLElement} */ (dialog.querySelector('[data-group-detail=tabs]'));
  const bodyEl = /** @type {HTMLElement} */ (dialog.querySelector('[data-group-detail=body]'));
  const closeButton = /** @type {HTMLElement} */ (
    dialog.querySelector('[data-group-detail=close]')
  );

  /** @type {string | null} */
  let groupId = null;
  /** @type {'overview' | 'edit'} */
  let mode = 'overview';
  /** @type {{ document: any, images: Record<string, any>, baseline: string } | null} */
  let draft = null;
  /** @type {{ flush: () => Promise<boolean | void>, hasPending: () => boolean, canSave: () => boolean, destroy: () => void } | null} */
  let editor = null;
  let allowImages = false;
  let version = 0;

  const signature = (/** @type {any} */ document, /** @type {any} */ images) =>
    JSON.stringify([document, images]);

  const surface = dialogSurface(dialog, {
    onRequestClose: async () => {
      if (await settle()) close();
    },
    fallback,
  });

  /** True when the draft was applied, discarded or never changed; false when the user stays. */
  async function settle() {
    if (!draft) return true;
    if ((await editor?.flush()) === false) return false;
    if (!dirty()) return true;
    const choice = await confirmDraft();
    if (choice === 'cancel') return false;
    if (choice === 'apply') return apply(false);
    return true;
  }

  function dirty() {
    return Boolean(
      draft && (editor?.hasPending() || signature(draft.document, draft.images) !== draft.baseline),
    );
  }

  function teardown() {
    version += 1;
    editor?.destroy();
    editor = null;
  }

  function close() {
    teardown();
    draft = null;
    mode = 'overview';
    allowImages = false;
    bodyEl.replaceChildren();
    // Closing first: the focus fallback still needs the group id to find its node.
    surface.close();
    groupId = null;
  }

  /** @param {boolean} closeAfter */
  async function apply(closeAfter) {
    if (!groupId || !draft) return false;
    if ((await editor?.flush()) === false || editor?.canSave() === false) return false;
    const { document, images } = draft;
    if (!onApply(groupId, { document, images })) return false;
    if (closeAfter) {
      close();
      announce('editorSaveSuccess');
    }
    return true;
  }

  function beginDraft() {
    const current = group(/** @type {string} */ (groupId));
    const document = structuredClone(current?.document || EMPTY_DOCUMENT());
    const images = structuredClone(current?.images || {});
    draft = { document, images, baseline: signature(document, images) };
  }

  /** @param {'overview' | 'edit'} next */
  async function switchTo(next) {
    if (next === mode) return;
    if (!(await settle())) return;
    mode = next;
    draft = null;
    if (next === 'edit') beginDraft();
    render();
    tabsEl.querySelector(`[data-tab=${next}]`)?.focus();
  }

  function renderTabs() {
    tabsEl.replaceChildren(
      ...['overview', 'edit'].map((name) => {
        const button = document.createElement('button');
        const label = t(name === 'edit' ? 'blockEditor' : 'overview');
        button.type = 'button';
        button.dataset.tab = name;
        button.textContent = label;
        button.title = label;
        button.className = mode === name ? 'active' : '';
        button.setAttribute('aria-pressed', String(mode === name));
        button.onclick = () => switchTo(/** @type {'overview' | 'edit'} */ (name));
        return button;
      }),
    );
  }

  function renderOverview(/** @type {any} */ current, /** @type {number} */ token) {
    const doc = current.document;
    bodyEl.innerHTML = '<div class="reading-layout"><div class="markdown"></div></div>';
    const host = /** @type {HTMLElement} */ (bodyEl.querySelector('.markdown'));
    if (!doc?.components?.length) {
      host.innerHTML = '<p class="muted">' + esc(t('groupNoContent')) + '</p>';
      return;
    }
    const stand = {
      title: current.title,
      content: '',
      extensions: { [DOCUMENT]: doc, [IMAGE_NAMESPACE]: current.images || {} },
    };
    renderHTMLDocument(host, stand, { allowImages, videos: true }).catch(() => {
      if (token === version) host.textContent = t('errorDiagram');
    });
    if (!allowImages && hasRemoteImage(doc)) bodyEl.append(imageOptIn());
  }

  function imageOptIn() {
    const wrap = document.createElement('div');
    wrap.className = 'image-opt';
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = t('imageNotice');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = t('loadImages');
    button.onclick = () => {
      allowImages = true;
      render();
    };
    wrap.append(note, button);
    return wrap;
  }

  function renderEdit(/** @type {number} */ token) {
    const form = document.createElement('form');
    form.className = 'editor';
    form.innerHTML =
      '<div id="block-editor" aria-label="' +
      esc(t('blockEditor')) +
      '"></div><div class="form-errors" role="alert"></div><div class="editor-actions">' +
      '<button type="button" data-group-detail="discard">' +
      esc(t('discardChanges')) +
      '</button><button class="primary" type="submit" data-group-detail="apply">' +
      esc(t('apply')) +
      '</button></div>';
    bodyEl.replaceChildren(form);
    form.onsubmit = (event) => {
      event.preventDefault();
      void apply(true);
    };
    const discard = /** @type {HTMLButtonElement} */ (
      form.querySelector('[data-group-detail=discard]')
    );
    discard.onclick = async () => {
      if (dirty() && (await confirmDraft()) !== 'discard') return;
      mode = 'overview';
      draft = null;
      render();
    };
    const state = /** @type {NonNullable<typeof draft>} */ (draft);
    const stand = {
      title: group(/** @type {string} */ (groupId))?.title || '',
      extensions: { [DOCUMENT]: state.document, [IMAGE_NAMESPACE]: state.images },
    };
    mountBlockEditor(
      /** @type {HTMLElement} */ (form.querySelector('#block-editor')),
      stand,
      (/** @type {any} */ document, /** @type {string} */ _text, /** @type {any} */ images) => {
        state.document = document;
        state.images = images;
      },
      () => token === version,
    )
      .then((mounted) => {
        if (token !== version) mounted?.destroy();
        else editor = mounted;
      })
      .catch(() => announce('errorImport'));
  }

  function render() {
    teardown();
    const token = version;
    const current = group(/** @type {string} */ (groupId));
    if (!current) return close();
    dialog.classList.toggle('detail-reading', mode === 'overview');
    titleEl.textContent = current.title;
    closeButton.title = t('close');
    closeButton.setAttribute('aria-label', t('close'));
    renderTabs();
    if (mode === 'overview') renderOverview(current, token);
    else renderEdit(token);
  }

  closeButton.onclick = () => void surface.requestClose();

  return {
    get open() {
      return dialog.open;
    },
    get dirty() {
      return dirty();
    },
    get groupId() {
      return groupId;
    },
    /** Opens the reading view of a group; false when the group does not exist. @param {string} id */
    show(id) {
      if (dialog.open || !group(id)) return false;
      groupId = id;
      mode = 'overview';
      draft = null;
      render();
      surface.show(titleEl);
      return true;
    },
    /** Closes without asking; used when the project is replaced under the dialog. */
    dismiss() {
      if (dialog.open) close();
    },
  };
}
