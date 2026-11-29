import { shapes, shapePoints } from '../graph/shape-registry.js';
import { t, getLocale } from '../i18n/index.js';
import { escapeHTML as esc } from '../common/html.js';
const kindIcons = {
  card: 'M4 3 20 4 19 20 4 21V3Zm1 13 4 4M8 8h8M8 12h6',
  text: 'M4 5V3h16v2M12 3v18M8 21h8',
  image: 'M3 4 21 3v18L3 20V4Zm0 12 6-6 5 5 3-3 4 5M16 8h.01',
  'image-text': 'M3 3h18v13H3V3Zm0 10 6-6 6 6 3-3 3 3M4 20h16',
  'timeline-group': 'M3 4h18v16H3V4Zm5 5h8v6H8V9Zm2 2h4',
};
export function createShapePalette({ host, region, onCreate, locked, groupLocked, onGroupLocked }) {
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = 'image/png,image/jpeg,image/webp,image/gif';
  file.hidden = true;
  host.after(file);
  let pending = null,
    renderedLocale = null,
    renderedLocked = null,
    renderedGroupLocked = null;
  const create = (option, point) => {
    if (locked()) return;
    if (option.kind === 'timeline-group' && groupLocked()) {
      onGroupLocked();
      return;
    }
    if (['image', 'image-text'].includes(option.kind)) {
      pending = { option, point };
      file.click();
    } else onCreate(option, point);
  };
  file.onchange = () => {
    const chosen = file.files[0];
    file.value = '';
    const ctx = pending;
    pending = null;
    if (ctx && chosen && !locked()) onCreate(ctx.option, ctx.point, chosen);
  };
  region.addEventListener('dragover', (e) => {
    if ([...e.dataTransfer.types].includes('application/x-card-atlas-node') && !locked()) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  });
  region.addEventListener('drop', (e) => {
    const value = e.dataTransfer.getData('application/x-card-atlas-node');
    if (!value || locked()) return;
    e.preventDefault();
    try {
      const option = JSON.parse(value);
      if (
        ['card', 'text', 'image', 'image-text', 'timeline-group'].includes(option.kind) &&
        (!option.shape || Object.hasOwn(shapes, option.shape))
      )
        create(
          { kind: option.kind, ...(option.shape ? { shape: option.shape } : {}) },
          { x: e.clientX, y: e.clientY },
        );
    } catch {
      /* Ignore unrelated drag payloads. */
    }
  });
  function render() {
    const locale = getLocale(),
      disabled = locked(),
      blockedGroup = groupLocked();
    if (renderedLocale === locale) {
      if (renderedLocked !== disabled)
        for (const button of host.querySelectorAll('button')) button.disabled = disabled;
      renderedLocked = disabled;
      if (renderedGroupLocked !== blockedGroup) syncGroupButton();
      return;
    }
    renderedLocale = locale;
    renderedLocked = disabled;
    host.innerHTML =
      '<h2>' +
      esc(t('nodeLibrary')) +
      '</h2><p class="library-hint">' +
      esc(t('libraryHint')) +
      '</p><h3>' +
      esc(t('kindGroup')) +
      '</h3><div class="kind-palette"></div><h3>' +
      esc(t('shapeGroup')) +
      '</h3><div class="shape-palette"></div>';
    for (const [kind, key] of [
      ['card', 'kindCard'],
      ['text', 'kindText'],
      ['image-text', 'kindImageText'],
      ['timeline-group', 'kindTimelineGroup'],
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.paletteKind = kind;
      button.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
        kindIcons[kind] +
        '"/></svg><span>' +
        esc(t(key)) +
        '</span>';
      wire(button, { kind });
      host.querySelector('.kind-palette').append(button);
    }
    syncGroupButton();
    for (const shape of Object.keys(shapes)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.paletteShape = shape;
      button.innerHTML =
        '<svg viewBox="-2 -2 52 44" aria-hidden="true"><polygon points="' +
        shapePoints(shape, { width: 48, height: 40 }, 6)
          .map((p) => p.x + ',' + p.y)
          .join(' ') +
        '"/></svg><span>' +
        esc(t(shape)) +
        '</span>';
      wire(button, { shape, kind: 'text' });
      host.querySelector('.shape-palette').append(button);
    }
  }
  // aria-disabled (not disabled) keeps the tooltip that explains why Timeline groups are unavailable.
  function syncGroupButton() {
    const button = host.querySelector('[data-palette-kind="timeline-group"]');
    renderedGroupLocked = groupLocked();
    if (!button) return;
    if (renderedGroupLocked) button.setAttribute('aria-disabled', 'true');
    else button.removeAttribute('aria-disabled');
    button.title = t(renderedGroupLocked ? 'timelineGroupBoardOnly' : 'kindTimelineGroupHint');
  }
  function wire(button, option) {
    button.disabled = locked();
    button.draggable = true;
    button.onclick = () => create(option, null);
    button.ondragstart = (e) => {
      if (locked()) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.setData('application/x-card-atlas-node', JSON.stringify(option));
      e.dataTransfer.effectAllowed = 'copy';
    };
  }
  return { render };
}
