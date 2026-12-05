import { t, number, getLocale, statusLabel } from '../i18n/index.js';
import { search, searchExcerpt } from '../store/project-store.js';
import { effectiveStatus, statusSet } from '../graph/card-status.js';
import { projectIndex } from '../graph/project-index.js';
import { ownerOf } from '../graph/card-scope.js';
import { stampTitleIcon } from '../common/title-icon.js';
import { titleIcon } from '../graph/title-icon.js';
export function createCardList({ host, status, onSelect }) {
  let listProject = null,
    listQuery = null,
    listLocale = null,
    listSelection = null;
  host.addEventListener('click', async (event) => {
    const row = event.target.closest?.('.card-row');
    if (row && host.contains(row)) await onSelect(row.dataset.cardId);
  });
  function setCount(count, query) {
    const kind = query ? 'searchCountMatches' : 'searchCountAll';
    status.textContent = t(count === 1 ? kind + 'One' : kind, { count: number(count) });
    // The "no notes found" line already says it: a lone "0 results" above it is noise.
    status.hidden = count === 0 && Boolean(query);
  }
  function renderList({ project, query, selection }) {
    if (listProject === project && listQuery === query && listLocale === getLocale()) {
      if (listSelection)
        host
          .querySelector('[data-card-id="' + CSS.escape(listSelection) + '"]')
          ?.classList.remove('active');
      if (selection?.kind === 'card')
        host
          .querySelector('[data-card-id="' + CSS.escape(selection.id) + '"]')
          ?.classList.add('active');
      listSelection = selection?.kind === 'card' ? selection.id : null;
      return;
    }
    listProject = project;
    listQuery = query;
    listLocale = getLocale();
    listSelection = selection?.kind === 'card' ? selection.id : null;
    const { degrees } = projectIndex(project);
    const { byId: statusById } = statusSet(project);
    const labelOf = (card) => {
      const id = effectiveStatus(card);
      return statusLabel(id, statusById.get(id)?.label);
    };
    host.replaceChildren();
    const cards = search(project.cards, query, labelOf);
    setCount(cards.length, query);
    if (!cards.length && query) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = t('noResults');
      host.append(p);
    }
    let titles = null;
    cards.forEach((c, i) => {
      const btn = document.createElement('div');
      btn.setAttribute('role', 'option');
      btn.id = 'search-option-' + i;
      btn.setAttribute('aria-selected', 'false');
      btn.className =
        'card-row' + (selection?.kind === 'card' && selection.id === c.id ? ' active' : '');
      btn.dataset.cardId = c.id;
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = c.style.backgroundColor;
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = c.title;
      stampTitleIcon(name, titleIcon(c));
      const degree = document.createElement('span');
      degree.className = 'degree';
      degree.textContent = number(degrees.get(c.id) || 0);
      btn.append(dot, name);
      const cardStatus = effectiveStatus(c);
      const badge = document.createElement('span');
      badge.className = 'card-row-status';
      badge.dataset.cardStatus = cardStatus;
      badge.dataset.statusColor = statusById.get(cardStatus)?.color ?? '';
      badge.textContent = labelOf(c);
      btn.append(badge);
      btn.append(degree);
      const ownerId = ownerOf(c);
      if (ownerId) {
        titles ||= new Map(project.cards.map((card) => [card.id, card.title]));
        const scope = document.createElement('small');
        scope.className = 'search-excerpt';
        scope.textContent = t('boardScopeIn', { title: titles.get(ownerId) ?? '' });
        btn.append(scope);
        btn.classList.add('has-excerpt');
      }
      const excerpt = query && searchExcerpt(c, query);
      if (excerpt) {
        const snippet = document.createElement('small');
        snippet.className = 'search-excerpt';
        const q = query.trim();
        const index = excerpt.toLocaleLowerCase().indexOf(q.toLocaleLowerCase());
        snippet.append(document.createTextNode(excerpt.slice(0, index)));
        const mark = document.createElement('mark');
        mark.textContent = excerpt.slice(index, index + q.length);
        snippet.append(mark, document.createTextNode(excerpt.slice(index + q.length)));
        btn.append(snippet);
        btn.classList.add('has-excerpt');
      }
      host.append(btn);
    });
  }
  return renderList;
}
