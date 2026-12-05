import { overviewElement, updateCardMetadata, paintSpeak } from './overview.js';
import { isPinned } from '../graph/card-metadata.js';
import { statusSet } from '../graph/card-status.js';
import { cardGroups } from '../graph/card-groups.js';
import { edgeRoute } from '../graph/edge-routing.js';
import { createEdgeEditor, applyEdgePath } from './edge-editor.js';
import { createAutoEdges } from './auto-edges.js';
import { installResize } from './resize-node.js';
import { installMultiSelection, startGroupDrag } from './multi-selection.js';
import { createGroupFrames } from './group-frames.js';
import { createBoardFrames } from './board-frames.js';
import { applyShape } from './shape-view.js';
import { appearance } from '../detail/appearance.js';
import { projectIndex } from '../graph/project-index.js';
import { visibility } from '../graph/radial-layout.js';
import { branchCards } from '../graph/branch-focus.js';
import { geometry, nodeStyle, MIND, relationKind, branchInfo } from '../graph/mind-map.js';
import { applyAppearance } from '../detail/appearance.js';
import cytoscape from '../../vendor/cytoscape-entry.js';
import { t, getLocale } from '../i18n/index.js';
const ARRANGED_DRAG_SLOP = 4; // px of movement that counts as a drag attempt
const FIT_PADDING = 65; // px margin kept around fitted content
const FIT_TOOLS_GAP = 12; // px kept clear between fitted content and the selection toolbar
const cid = (id) => 'c:' + id,
  rid = (id) => 'r:' + id;
export class GraphAdapter {
  constructor(region, layer, callbacks) {
    this.region = region;
    this.layer = layer;
    this.callbacks = callbacks;
    this.cards = new Map();
    this.selectedCards = new Set();
    this.space = false;
    this.moving = false;
    this.cy = cytoscape({
      container: document.querySelector('#graph'),
      elements: [],
      layout: { name: 'preset' },
      minZoom: 0.1,
      maxZoom: 4,
      selectionType: 'single',
      boxSelectionEnabled: false,
      autounselectify: true,
      style: [
        {
          selector: 'node',
          style: {
            shape: 'data(nodeShape)',
            'shape-polygon-points': 'data(polygon)',
            width: 'data(width)',
            height: 'data(height)',
            'background-opacity': 0,
            'border-width': 0,
            label: '',
          },
        },
        {
          selector: 'edge',
          style: {
            'curve-style': 'bezier',
            'line-color': 'data(color)',
            width: 1.6,
            'target-arrow-color': 'data(color)',
            'source-arrow-color': 'data(color)',
            'target-arrow-shape': 'data(endArrow)',
            'source-arrow-shape': 'data(startArrow)',
            'line-style': 'data(line)',
            label: 'data(label)',
            'font-family': 'Segoe UI, sans-serif',
            'font-size': 11,
            'min-zoomed-font-size': 8,
            color: '#52645b',
            'text-background-color': '#f5f7f5',
            'text-background-opacity': 1,
            'text-background-padding': 4,
            'text-rotation': 'autorotate',
            'arrow-scale': 0.8,
          },
        },
        {
          selector: 'edge.mind-edge',
          style: {
            'curve-style': 'unbundled-bezier',
            'control-point-distances': 55,
            'control-point-weights': 0.5,
            width: 2.5,
          },
        },
        {
          selector: 'edge.reference-edge',
          style: { 'line-style': 'dashed', opacity: 0.55, width: 1.3 },
        },
        { selector: 'edge.focus-dimmed', style: { opacity: 0.15 } },
        { selector: 'edge.viewport-moving, edge.group-preview', style: { visibility: 'hidden' } },
        { selector: 'edge.selected', style: { width: 3, 'line-color': '#28594b' } },
        { selector: 'edge.route-straight', style: { 'curve-style': 'straight' } },
        {
          selector: 'edge.route-orthogonal',
          style: { 'curve-style': 'taxi', 'taxi-direction': 'auto', 'taxi-turn': '50%' },
        },
        {
          selector: 'edge.route-zigzag',
          style: {
            'curve-style': 'segments',
            'segment-distances': '28 -28 28',
            'segment-weights': '0.25 0.5 0.75',
          },
        },
      ],
    });
    this.cy.on('viewport', () => {
      this.edgeEditor?.cancel();
      this.cancelGesture?.();
      this.deferEdges();
      this.view();
      callbacks.viewport(this.cy.zoom(), this.cy.pan());
    });
    this.edgeEditor = createEdgeEditor(this);
    this.autoEdges = createAutoEdges(this);
    this.cy.on('tap', 'edge', (e) =>
      callbacks.select({ kind: 'relation', id: e.target.data('appId') }, false, true),
    );
    this.cy.on('tap', (e) => {
      if (e.target === this.cy) callbacks.select(null);
    });
    region.addEventListener('pointerdown', (e) => {
      if (this.space || e.button === 1) this.panStart(e);
    });
    // One delegated handler serves every status chip; the host decides whether it may open.
    region.addEventListener('click', (e) => {
      const chip = e.target.closest('.card-status-chip');
      if (chip) this.callbacks.status(chip.closest('.graph-card').dataset.id, chip);
      const color = e.target.closest('.card-color-button');
      if (color) this.callbacks.color(color.closest('.graph-card').dataset.id, color);
      const board = e.target.closest('.card-board-badge');
      if (board) this.callbacks.board(board.closest('.graph-card').dataset.id);
      const group = e.target.closest('.card-group-button');
      if (group) this.callbacks.group(group.closest('.graph-card').dataset.id, group);
      const speak = e.target.closest('.card-speak');
      if (speak) {
        e.stopPropagation();
        const id = speak.closest('.graph-card').dataset.id;
        if (speak.dataset.state === 'empty') this.callbacks.editSpeech?.(id, speak);
        else this.callbacks.speak?.(id, speak);
      }
      const speakEdit = e.target.closest('.card-speak-edit');
      if (speakEdit) {
        e.stopPropagation();
        this.callbacks.editSpeech?.(speakEdit.closest('.graph-card').dataset.id, speakEdit);
      }
    });
    installMultiSelection(this);
    this.groupFrames = createGroupFrames(this);
    this.boardFrames = createBoardFrames(this);
    this.observer = new ResizeObserver(() => {
      this.cy.resize();
      this.view();
    });
    this.observer.observe(region);
  }
  // Arranged overview: cards sit at projected positions, so connecting and resizing are off.
  arranged() {
    return Boolean(this.callbacks.arranged?.());
  }
  sync(project, selection, view = 'card', options = {}) {
    this.edgeEditor.cancel();
    this.cancelGesture?.();
    this.cancelResize?.();
    this.selectedCards = new Set(
      options.selectedCards || (selection?.kind === 'card' ? [selection.id] : []),
    );
    if (
      this.activeView !== view ||
      this.lastPreview !== options.positions ||
      this.lastCollapsed !== options.collapsed ||
      this.lastFrames !== options.frames
    ) {
      this.lastFrames = options.frames;
      this.lastPreview = options.positions;
      this.lastCollapsed = options.collapsed;
      this.lastProject = null;
      this.activeView = view;
    }
    if (this.lastProject === project) {
      this.paintSelection(this.selectedCards);
      this.syncFocus(project, view, options, false);
      if (this.lastSelection?.kind === 'relation')
        this.cy.getElementById(rid(this.lastSelection.id)).removeClass('selected');
      if (selection?.kind === 'relation')
        this.cy.getElementById(rid(selection.id)).addClass('selected');
      if (this.lastLocale !== getLocale()) {
        for (const el of this.cards.values()) {
          for (const text of el.querySelectorAll('[data-overview-field]'))
            text.setAttribute(
              'aria-label',
              el.classList.contains('pinned-card')
                ? t('pinnedReadOnly')
                : t('editOverviewField', {
                    field: t(text.dataset.overviewField),
                    value: text.textContent,
                  }),
            );
          const b = el.querySelector('.connector');
          if (b.title !== t('dragConnector')) {
            b.title = t('dragConnector');
            b.setAttribute('aria-label', t('dragConnector'));
          }
        }
        for (const el of this.cards.values()) {
          const resize = el.querySelector('.resize-handle');
          if (resize) {
            resize.title = t('resizeNode');
            resize.setAttribute('aria-label', t('resizeNode'));
          }
          const toggle = el.querySelector('.branch-toggle');
          if (toggle) {
            toggle.setAttribute(
              'aria-label',
              t(toggle.dataset.expanded === 'true' ? 'collapseBranch' : 'expandBranchCount', {
                count: toggle.dataset.count,
                title: el.getAttribute('aria-label'),
              }),
            );
            toggle.title = toggle.getAttribute('aria-label');
          }
          const count = el.querySelector('.card-open');
          if (count) {
            count.title =
              t('openDetail') + ' · ' + t('connectionCount', { count: count.dataset.count });
            count.setAttribute(
              'aria-label',
              t('openDetail') + ': ' + el.getAttribute('aria-label'),
            );
          }
          const more = el.querySelector('.more-tags');
          if (more) more.title = t('moreTags', { tags: more.dataset.tags });
        }
        const statuses = statusSet(project);
        for (const [id, el] of this.cards)
          updateCardMetadata(
            el,
            projectIndex(project).cards.get(id),
            this.callbacks.boardCount(id),
            statuses,
          );
        this.lastLocale = getLocale();
      }
      this.lastSelection = selection;
      this.edgeEditor.sync(project, selection);
      this.autoEdges.sync(project, view, this.hiddenNodes || new Set());
      this.groupFrames.sync(project, this.hiddenNodes || new Set());
      this.boardFrames.sync(project, options.frames || null);
      this.paintGroupButtons(project);
      this.view();
      return;
    }
    this.lastSelection = selection;
    this.lastProject = project;
    const info = branchInfo(project);
    const index = projectIndex(project);
    const statuses = statusSet(project);
    const visible = visibility(project, view === 'mind' ? options.collapsed : undefined);
    this.hiddenNodes = view === 'mind' ? visible.hidden : new Set();
    const { degrees } = index;
    this.cy.batch(() => {
      const desired = new Set([
        ...project.cards.map((c) => cid(c.id)),
        ...project.relations.map((r) => rid(r.id)),
      ]);
      this.cy.elements().forEach((e) => {
        if (!desired.has(e.id())) e.remove();
      });
      for (const originalCard of project.cards) {
        const g = geometry(project, originalCard, view);
        const c = {
          ...originalCard,
          ...g,
          position: options.positions?.[originalCard.id] || g.position,
        };
        let node = this.cy.getElementById(cid(c.id));
        const data = {
          id: cid(c.id),
          appId: c.id,
          width: c.size.width,
          height: c.size.height,
          nodeShape: appearance(c).shape ? 'polygon' : 'round-rectangle',
          polygon: [-1, -1, 1, -1, 1, 1, -1, 1],
        };
        const pos = { x: c.position.x + c.size.width / 2, y: c.position.y + c.size.height / 2 };
        if (node.empty()) node = this.cy.add({ group: 'nodes', data, position: pos });
        else {
          node.data(data);
          node.position(pos);
        }
        if (isPinned(c)) node.ungrabify();
        else node.grabify();
        let el = this.cards.get(c.id);
        if (!el) {
          el = document.createElement('article');
          el.className = 'graph-card';
          el.dataset.id = c.id;
          el.tabIndex = 0;
          el.setAttribute('role', 'button');
          this.layer.append(el);
          this.cards.set(c.id, el);
          el.addEventListener('pointerdown', (e) => this.cardStart(e, c.id));
          el.addEventListener('dblclick', (e) => {
            if (
              !e.target.closest(
                '.card-status-chip, .card-color-button, .card-group-button, .card-board-badge, .card-speak, .card-speak-edit',
              )
            )
              this.callbacks.open({ kind: 'card', id: c.id });
          });
          el.addEventListener('keydown', (e) => {
            if (
              e.key === 'Enter' &&
              !e.target.closest(
                '.card-status-chip, .card-color-button, .card-group-button, .card-board-badge, .card-speak, .card-speak-edit',
              )
            ) {
              e.preventDefault();
              this.callbacks.open({ kind: 'card', id: c.id });
            }
          });
        }
        el.hidden = this.hiddenNodes.has(c.id);
        node.style('display', el.hidden ? 'none' : 'element');
        el.replaceChildren();
        const overview = overviewElement(c, view, c.size, false);
        el.classList.toggle('paper-note', overview.classList.contains('paper-note'));
        el.classList.toggle('mind-node', view === 'mind');
        el.classList.toggle('compact-summary', overview.classList.contains('compact-summary'));
        el.append(...overview.children);
        for (const target of el.querySelectorAll('[data-overview-field]')) {
          target.tabIndex = 0;
          target.setAttribute('role', 'button');
          target.setAttribute(
            'aria-label',
            isPinned(c)
              ? t('pinnedReadOnly')
              : t('editOverviewField', {
                  field: t(target.dataset.overviewField),
                  value: target.textContent,
                }),
          );
          target.onpointerdown = (e) => e.stopPropagation();
          target.ondblclick = (e) => {
            e.stopPropagation();
            if (this.activeView === 'mind') this.callbacks.open({ kind: 'card', id: c.id });
          };
          const edit = (e) => {
            e.stopPropagation();
            if (isPinned(c)) {
              this.callbacks.open({ kind: 'card', id: c.id });
              return;
            }
            if (!this.callbacks.locked()) {
              this.callbacks.overview(c.id, target, target.dataset.overviewField);
              return;
            }
            // Mind keeps its pre-existing fallback while connect/feedback/preview locks the canvas.
            if (this.activeView !== 'mind') return;
            if (e.type === 'keydown') this.callbacks.open({ kind: 'card', id: c.id });
            else this.callbacks.select({ kind: 'card', id: c.id });
          };
          target.onclick = edit;
          target.onkeydown = (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              edit(e);
            }
          };
        }
        const date = el.querySelector('.card-created-date');
        date.tabIndex = isPinned(c) ? -1 : 0;
        date.setAttribute('aria-disabled', String(isPinned(c)));
        updateCardMetadata(el, c, this.callbacks.boardCount(c.id), statuses);
        date.onpointerdown = (e) => e.stopPropagation();
        date.ondblclick = (e) => e.stopPropagation();
        const openDate = () => {
          if (!isPinned(c) && !this.callbacks.locked()) this.callbacks.date(c.id, date);
        };
        date.onclick = openDate;
        date.onkeydown = (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            openDate();
          }
        };
        const speak = el.querySelector('.card-speak');
        speak.tabIndex = speak.hidden ? -1 : 0;
        if (c.id === this.speakingId) paintSpeak(speak, true);
        const speakEdit = el.querySelector('.card-speak-edit');
        speakEdit.tabIndex = 0;
        for (const button of [speak, speakEdit]) {
          for (const event of ['pointerdown', 'dblclick'])
            button.addEventListener(event, (e) => e.stopPropagation());
          button.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
          });
        }
        const pin = el.querySelector('.card-pin');
        pin.disabled = false;
        for (const event of ['pointerdown', 'dblclick'])
          pin.addEventListener(event, (e) => e.stopPropagation());
        pin.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
        });
        pin.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!this.callbacks.locked()) {
            const focused = document.activeElement === pin;
            this.callbacks.pin(c.id);
            if (focused)
              this.cards.get(c.id)?.querySelector('.card-pin')?.focus({ preventScroll: true });
          }
        });
        const open = document.createElement('button');
        open.className = 'card-open';
        open.type = 'button';
        open.textContent = '↗';
        open.dataset.count = degrees.get(c.id) || 0;
        open.title = t('openDetail') + ' · ' + t('connectionCount', { count: open.dataset.count });
        open.setAttribute('aria-label', t('openDetail') + ': ' + c.title);
        open.addEventListener('pointerdown', (event) => event.stopPropagation());
        open.addEventListener('dblclick', (event) => event.stopPropagation());
        open.addEventListener('keydown', (event) => event.stopPropagation());
        open.addEventListener('click', (event) => {
          event.stopPropagation();
          this.callbacks.open({ kind: 'card', id: c.id });
        });
        const kicker = el.querySelector('.card-kicker');
        if (kicker) kicker.append(open);
        else el.append(open);
        const connector = document.createElement('button');
        connector.className = 'connector';
        connector.disabled = isPinned(c) || this.arranged();
        connector.title = t('dragConnector');
        connector.setAttribute('aria-label', t('dragConnector'));
        connector.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          this.connectorStart(e, c.id);
        });
        connector.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          e.stopPropagation();
          this.callbacks.connectFrom(c.id);
        });
        const config = nodeStyle(c),
          simple = view === 'mind' || config.kind !== 'card';
        el.classList.toggle('simple-node', simple);
        el.classList.toggle('image-only', config.kind === 'image');
        el.classList.toggle(
          'root-node',
          view === 'mind' && project.extensions?.[MIND]?.rootId === c.id,
        );
        el.classList.toggle('detached-node', view === 'mind' && !info.get(c.id)?.connected);
        el.dataset.nodeKind = config.kind;
        el.style.setProperty(
          '--branch-color',
          view === 'mind' ? info.get(c.id)?.color || '#347d68' : c.style.borderColor,
        );
        if (view === 'mind') {
          const marker = document.createElement('span');
          marker.className = 'node-hierarchy-marker';
          marker.dataset.i18n =
            project.extensions?.[MIND]?.rootId === c.id
              ? 'rootNode'
              : info.get(c.id)?.connected
                ? 'branchNode'
                : 'detachedNode';
          marker.textContent = t(marker.dataset.i18n);
          el.append(marker);
        }
        const children = visible.children.get(c.id) || [];
        if (view === 'mind' && children.length) {
          const collapsed = options.collapsed?.has(c.id),
            button = document.createElement('button');
          button.type = 'button';
          button.className = 'branch-toggle';
          button.dataset.count = collapsed ? visible.counts.get(c.id) || 0 : 0;
          button.dataset.expanded = String(!collapsed);
          button.textContent = collapsed ? '+' + button.dataset.count : '−';
          button.setAttribute('aria-expanded', String(!collapsed));
          button.setAttribute(
            'aria-label',
            t(collapsed ? 'expandBranchCount' : 'collapseBranch', {
              count: button.dataset.count,
              title: c.title,
            }),
          );
          button.title = button.getAttribute('aria-label');
          button.disabled = Boolean(options.positions);
          for (const name of ['pointerdown', 'dblclick', 'keydown'])
            button.addEventListener(name, (e) => e.stopPropagation());
          button.onclick = (e) => {
            e.stopPropagation();
            this.callbacks.collapse?.(c.id);
          };
          el.append(button);
        }
        el.append(connector);
        applyAppearance(el, c);
        if (
          view === 'mind' &&
          config.kind === 'card' &&
          !appearance(c).shape &&
          c.extensions?.['card-atlas:appearance']?.radius === undefined
        )
          el.style.borderRadius = '20px';
        el.style.width = c.size.width + 'px';
        el.style.height = c.size.height + 'px';
        el.style.left = c.position.x + 'px';
        el.style.top = c.position.y + 'px';
        const points = applyShape(el, c, c.size);
        if (points)
          node.data(
            'polygon',
            points.flatMap((p) => [(p.x / c.size.width) * 2 - 1, (p.y / c.size.height) * 2 - 1]),
          );
        installResize(this, el, c, c.size);
        el.classList.toggle('selected', this.selectedCards.has(c.id));
        el.setAttribute('aria-label', c.title);
        el.setAttribute('aria-pressed', String(this.selectedCards.has(c.id)));
      }
      for (const [id, el] of this.cards)
        if (!index.cards.has(id)) {
          el.remove();
          this.cards.delete(id);
        }
      const automatic = this.autoEdges.sync(project, view, this.hiddenNodes);
      for (const r of project.relations) {
        let edge = this.cy.getElementById(rid(r.id));
        const data = {
          id: rid(r.id),
          appId: r.id,
          appSource: r.source,
          appTarget: r.target,
          source: cid(r.source),
          target: cid(r.target),
          label: r.label,
          color:
            view === 'mind'
              ? r.extensions?.[MIND]?.color || info.get(r.target)?.color || r.style.color
              : r.style.color,
          line:
            r.style.line === 'solid' ? 'solid' : r.style.line === 'dashed' ? 'dashed' : 'dotted',
          startArrow: ['start', 'both'].includes(r.style.arrow) ? 'triangle' : 'none',
          endArrow: ['end', 'both'].includes(r.style.arrow) ? 'triangle' : 'none',
        };
        if (edge.empty()) edge = this.cy.add({ group: 'edges', data });
        else {
          if (edge.data('source') !== data.source || edge.data('target') !== data.target)
            edge.move({ source: data.source, target: data.target });
          edge.data(data);
        }
        edge.style(
          'display',
          this.hiddenNodes.has(r.source) || this.hiddenNodes.has(r.target) ? 'none' : 'element',
        );
        edge.toggleClass('mind-edge', view === 'mind');
        edge.toggleClass('reference-edge', view === 'mind' && relationKind(r) === 'reference');
        for (const route of ['straight', 'orthogonal', 'zigzag'])
          edge.toggleClass('route-' + route, view !== 'mind' && edgeRoute(r) === route);
        // Stored waypoints belong to the real layout; an arranged overview draws default routes.
        applyEdgePath(
          edge,
          view === 'mind' || this.arranged() ? { extensions: {} } : r,
          view,
          this.arranged() ? undefined : automatic.get(r.id),
        );
        edge.toggleClass('selected', selection?.kind === 'relation' && selection.id === r.id);
      }
    });
    this.lastLocale = getLocale();
    this.paintedSelection = new Set(this.selectedCards);
    this.syncFocus(project, view, options, true);
    this.groupFrames.sync(project, this.hiddenNodes);
    this.boardFrames.sync(project, options.frames || null);
    this.paintedGroupsProject = null; // cards were rebuilt
    this.paintGroupButtons(project);
    this.edgeEditor.sync(project, selection);
    this.view();
  }
  // "+" on a note outside every group, "−" on a member; one pass per project/locale/availability.
  paintGroupButtons(project) {
    const available = Boolean(this.callbacks.groupButtons?.());
    const key = [getLocale(), available].join('|');
    if (project === this.paintedGroupsProject && key === this.paintedGroupsKey) return;
    this.paintedGroupsProject = project;
    this.paintedGroupsKey = key;
    const groups = cardGroups(project);
    const owner = new Map(groups.flatMap((g) => g.cardIds.map((id) => [id, g])));
    for (const [id, el] of this.cards) {
      const button = el.querySelector('.card-group-button');
      if (!button) continue;
      const group = owner.get(id);
      button.hidden = !available || (!group && !groups.length);
      if (button.hidden) continue;
      button.dataset.state = group ? 'member' : 'free';
      button.title = group ? t('groupRemoveCardFrom', { title: group.title }) : t('groupAddCards');
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-haspopup', group ? 'false' : 'menu');
    }
  }
  paintSelection(ids) {
    for (const id of new Set([...(this.paintedSelection || []), ...ids])) {
      if (Boolean(this.paintedSelection?.has(id)) === ids.has(id)) continue;
      const el = this.cards.get(id);
      el?.classList.toggle('selected', ids.has(id));
      el?.setAttribute('aria-pressed', String(ids.has(id)));
    }
    this.paintedSelection = new Set(ids);
  }
  // Session-only dimming; recompute the branch only when its memo key changes (CC-31).
  syncFocus(project, view, options, rebuilt) {
    const root = options.focusRoot || null;
    if (!root && !this.focusIds) return;
    const key = this.focusKey;
    if (
      !rebuilt &&
      key?.project === project &&
      key.view === view &&
      key.root === root &&
      key.collapsed === options.collapsed
    )
      return;
    this.focusKey = { project, view, root, collapsed: options.collapsed };
    const follow = view === 'mind' ? (r) => relationKind(r) === 'branch' : undefined;
    const ids = root ? branchCards(project, root, follow) : null;
    this.paintFocus(ids?.size ? ids : null);
  }
  paintFocus(ids) {
    this.focusIds = ids;
    for (const [id, el] of this.cards)
      el.classList.toggle('focus-dimmed', Boolean(ids) && !ids.has(id));
    this.cy.batch(() => {
      for (const edge of this.cy.edges())
        edge.toggleClass(
          'focus-dimmed',
          Boolean(ids) && !(ids.has(edge.data('appSource')) && ids.has(edge.data('appTarget'))),
        );
    });
  }
  deferEdges() {
    if (this.cy.edges().length < 1000) return;
    if (!this.edgeTimer) this.cy.edges().addClass('viewport-moving');
    clearTimeout(this.edgeTimer);
    this.edgeTimer = setTimeout(() => {
      this.edgeTimer = null;
      this.cy.edges().removeClass('viewport-moving');
    }, 160);
  }
  view() {
    const p = this.cy.pan(),
      z = this.cy.zoom();
    this.layer.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) scale(' + z + ')';
    this.groupFrames?.paint();
    this.boardFrames?.paint();
    this.edgeEditor?.paint();
    // Keep the full graph model; skip rasterizing offscreen DOM cards in large maps.
    const large = this.cards.size >= 200;
    const width = this.region.clientWidth,
      height = this.region.clientHeight;
    for (const node of this.cy.nodes()) {
      const el = this.cards.get(node.data('appId'));
      if (!el) continue;
      const pos = node.position();
      const halfWidth = (node.data('width') * z) / 2,
        halfHeight = (node.data('height') * z) / 2;
      const x = pos.x * z + p.x,
        y = pos.y * z + p.y;
      const outside =
        x + halfWidth < -120 ||
        y + halfHeight < -120 ||
        x - halfWidth > width + 120 ||
        y - halfHeight > height + 120;
      const visible = !large || !outside || el.contains(document.activeElement);
      const value = visible ? '' : 'hidden';
      if (el.style.visibility !== value) el.style.visibility = value;
    }
    const button = document.querySelector('#zoom-value');
    button.textContent = Math.round(z * 100) + '%';
  }
  graphPoint(clientX, clientY) {
    const rect = this.region.getBoundingClientRect(),
      p = this.cy.pan(),
      z = this.cy.zoom();
    return { x: (clientX - rect.left - p.x) / z, y: (clientY - rect.top - p.y) / z };
  }
  center() {
    const r = this.region.getBoundingClientRect();
    return this.graphPoint(r.left + r.width / 2, r.top + r.height / 2);
  }
  setViewport(v) {
    this.cy.viewport({ zoom: v.zoom, pan: v.position });
    this.view();
  }
  // Extra bottom margin so the selection toolbar (an overlay on the region) never covers fitted notes.
  fitToolsReserve() {
    const tools = document.getElementById('selection-tools');
    if (!tools || tools.hidden) return 0;
    const covered = this.region.getBoundingClientRect().bottom - tools.getBoundingClientRect().top;
    return covered > 0 ? Math.max(0, covered + FIT_TOOLS_GAP - FIT_PADDING) : 0;
  }
  fit() {
    const reserve = this.fitToolsReserve();
    this.cy.resize();
    const visible = this.cy.elements().filter((e) => e.style('display') !== 'none');
    const frames = this.groupFrames.bounds();
    const hasNodes = visible.nodes().length > 0;
    if (hasNodes && (frames.length || reserve)) {
      const b = visible.boundingBox();
      const left = Math.min(b.x1, ...frames.map((f) => f.x)),
        top = Math.min(b.y1, ...frames.map((f) => f.y));
      const right = Math.max(b.x2, ...frames.map((f) => f.x + f.width)),
        bottom = Math.max(b.y2, ...frames.map((f) => f.y + f.height));
      const zoom = Math.min(
        4,
        Math.max(
          0.1,
          Math.min(
            (this.region.clientWidth - 2 * FIT_PADDING) / (right - left),
            (this.region.clientHeight - 2 * FIT_PADDING - reserve) / (bottom - top),
          ),
        ),
      );
      this.cy.viewport({
        zoom,
        pan: {
          x: this.region.clientWidth / 2 - ((left + right) * zoom) / 2,
          y: (this.region.clientHeight - reserve) / 2 - ((top + bottom) * zoom) / 2,
        },
      });
      this.view();
      return;
    }
    if (hasNodes) this.cy.fit(visible, FIT_PADDING);
    else this.cy.viewport({ zoom: 1, pan: { x: 0, y: 0 } });
    this.view();
  }
  focus(id) {
    const n = this.cy.getElementById(cid(id));
    if (!n.empty()) {
      const zoom = Math.min(
        1.1,
        Math.max(
          0.3,
          Math.min(
            (this.region.clientWidth - 100) / n.data('width'),
            (this.region.clientHeight - 140) / n.data('height'),
          ),
        ),
      );
      const center = n.position();
      this.cy.viewport({
        zoom,
        pan: {
          x: this.region.clientWidth / 2 - center.x * zoom,
          y: this.region.clientHeight / 2 - center.y * zoom,
        },
      });
      this.view();
    }
  }
  focusRelation(id) {
    const edge = this.cy.getElementById(rid(id));
    if (edge.empty()) return;
    const group = edge.union(edge.connectedNodes());
    this.cy.fit(group, 80);
    if (this.cy.zoom() > 1.1) {
      this.cy.zoom(1.1);
      this.cy.center(group);
    }
    this.view();
  }
  // Brings the given cards into view without zooming in past a readable size.
  fitCards(ids) {
    let nodes = this.cy.collection();
    for (const id of ids) nodes = nodes.union(this.cy.getElementById(cid(id)));
    if (nodes.empty()) return;
    this.cy.resize();
    this.cy.fit(nodes, FIT_PADDING + this.fitToolsReserve());
    if (this.cy.zoom() > 1.1) {
      this.cy.zoom(1.1);
      this.cy.center(nodes);
    }
    this.view();
  }
  setTheme(theme) {
    const dark = theme === 'dark';
    const surface = window.getComputedStyle(this.region);
    const accent = surface.getPropertyValue('--accent').trim() || (dark ? '#9bd9bc' : '#28594b');
    this.cy
      .style()
      .selector('edge')
      .style({
        color: surface.getPropertyValue('--muted').trim() || (dark ? '#b7c8c0' : '#52645b'),
        'text-background-color':
          surface.getPropertyValue('--canvas').trim() || (dark ? '#2a342e' : '#f5f7f5'),
      })
      .selector('edge.selected')
      .style({
        'line-color': accent,
        'target-arrow-color': accent,
        'source-arrow-color': accent,
      })
      .update();
  }
  zoom(factor) {
    this.cy.zoom({
      level: Math.min(4, Math.max(0.1, this.cy.zoom() * factor)),
      renderedPosition: { x: this.region.clientWidth / 2, y: this.region.clientHeight / 2 },
    });
  }
  /** Repaints only the previous and the new speaker; `null` clears the speaking state. */
  setSpeaking(id) {
    const previous = this.speakingId;
    this.speakingId = id ?? null;
    for (const key of new Set([previous, this.speakingId])) {
      const button = key && this.cards.get(key)?.querySelector('.card-speak');
      if (button) paintSpeak(button, key === this.speakingId);
    }
  }
  resetZoom() {
    this.cy.zoom({
      level: 1,
      renderedPosition: { x: this.region.clientWidth / 2, y: this.region.clientHeight / 2 },
    });
  }
  cardStart(e, id) {
    if (
      e.target.closest(
        '.connector, .card-open, .branch-toggle, .resize-handle, .card-pin, .card-speak, .card-speak-edit, .card-created-date, .card-status-chip, .card-color-button, .card-group-button, .card-board-badge, [data-overview-field]',
      ) ||
      this.space ||
      e.button !== 0
    )
      return;
    if (this.callbacks.locked()) {
      this.callbacks.select({ kind: 'card', id });
      return;
    }
    if (startGroupDrag(this, e, id)) return;
    this.callbacks.select({ kind: 'card', id });
    if (this.arranged()) this.reportArrangedDrag(e);
  }
  // A press-and-drag on a card of the read-only overview gets one explanation per gesture.
  reportArrangedDrag(e) {
    const start = { x: e.clientX, y: e.clientY };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    const move = (ev) => {
      if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < ARRANGED_DRAG_SLOP) return;
      stop();
      this.callbacks.arrangedDrag?.();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }
  panStart(e) {
    if (!this.space && e.button !== 1) return;
    e.preventDefault();
    e.stopPropagation();
    const p = { ...this.cy.pan() },
      start = { x: e.clientX, y: e.clientY };
    this.cy.userPanningEnabled(false);
    const move = (ev) =>
      this.cy.pan({ x: p.x + ev.clientX - start.x, y: p.y + ev.clientY - start.y });
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      this.cy.userPanningEnabled(true);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end, { once: true });
  }
  connectorStart(e, id) {
    if (this.callbacks.locked() || this.arranged()) {
      this.callbacks.select({ kind: 'card', id });
      return;
    }
    e.preventDefault();
    const preview = document.querySelector('#connection-preview'),
      path = preview.querySelector('path'),
      rect = this.region.getBoundingClientRect();
    preview.style.display = 'block';
    const start = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    let active = true;
    const move = (ev) =>
      path.setAttribute(
        'd',
        'M ' +
          start.x +
          ' ' +
          start.y +
          ' L ' +
          (ev.clientX - rect.left) +
          ' ' +
          (ev.clientY - rect.top),
      );
    const cleanup = () => {
      active = false;
      preview.style.display = 'none';
      path.removeAttribute('d');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointercancel', cleanup);
    };
    const end = (ev) => {
      if (!active) return;
      const inside =
        ev.clientX >= rect.left &&
        ev.clientX <= rect.right &&
        ev.clientY >= rect.top &&
        ev.clientY <= rect.bottom;
      const hit = document.elementFromPoint(ev.clientX, ev.clientY);
      const target = hit?.closest('.graph-card')?.dataset.id;
      const point = this.graphPoint(ev.clientX, ev.clientY);
      // Dropping on a group frame (its title or its empty area) points the arrow at the group.
      const group = target
        ? null
        : hit?.closest('.group-frame')?.dataset.groupId || this.groupFrames.groupAt(point);
      cleanup();
      if (!inside) return;
      if (group) this.callbacks.groupConnection(id, group);
      else this.callbacks.connection(id, target || null, point);
    };
    const key = (ev) => {
      if (ev.key === 'Escape') cleanup();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end, { once: true });
    window.addEventListener('keydown', key);
    window.addEventListener('pointercancel', cleanup, { once: true });
  }
}
