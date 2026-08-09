/**
 * Panneau latéral : poste de travail de l'analyste.
 * Quatre onglets — pivots, extraction, dossier, historique.
 */
import { detectType, labelFor, iconFor } from '../lib/detectors.js';
import { sourcesFor, groupByCategory, buildUrl } from '../lib/sources.js';
import { defang } from '../lib/patterns.js';
import {
  getSettings,
  listCases,
  createCase,
  updateCase,
  deleteCase,
  getCase,
  setActiveCase,
  getActiveCaseId,
  ensureActiveCase,
  addToCase,
  removeFromCase,
  getHistory,
  clearHistory,
} from '../lib/storage.js';
import { EXPORT_FORMATS, fileNameFor } from '../lib/export.js';
import {
  el,
  clear,
  call,
  applyTheme,
  makeStatus,
  copyText,
  downloadText,
  shortDate,
  hasBroadHostAccess,
  requestBroadHostAccess,
} from '../lib/ui.js';

const $ = (id) => document.getElementById(id);

const state = {
  detection: { type: 'text', value: '', normalized: '' },
  settings: null,
  sources: [],
  filter: '',
  extraction: null,
  selected: new Set(),
  activeCase: null,
};

const setStatus = makeStatus($('status'));

/* ------------------------------------------------------------ initialisation */

async function init() {
  await applyTheme();
  state.settings = await getSettings();
  fillExportFormats();
  wireEvents();
  syncCopyButtons();

  // Les réglages peuvent changer pendant que le panneau est ouvert.
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local' || !changes['argus:settings']) return;
    state.settings = await getSettings();
    syncCopyButtons();
    renderPivots();
  });

  await refreshCase();
  await refreshHistory();
  await consumePending();
  $('query-input').focus();
}

function fillExportFormats() {
  const select = $('export-format');
  clear(select);
  for (const [key, format] of Object.entries(EXPORT_FORMATS)) {
    select.append(el('option', { value: key, text: format.label }));
  }
}

/** Récupère la requête déposée par le menu contextuel / raccourci clavier. */
async function consumePending() {
  const pending = await call('getPending').catch(() => null);
  if (!pending) return;
  await call('clearPending').catch(() => {});

  if (pending.rawValue) {
    $('query-input').value = pending.rawValue;
    analyze({ record: false });
  }
  if (pending.action === 'extract') {
    selectTab('tab-extract');
    scanPage();
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'argus:pending-updated') consumePending();
});

/* -------------------------------------------------------------- évènements */

function wireEvents() {
  $('btn-options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('btn-analyze').addEventListener('click', () => analyze());
  $('query-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') analyze();
  });
  $('query-input').addEventListener('input', () => updateTypeChip(detectType($('query-input').value)));

  // « Copier » suit le réglage `defangOnCopy` ; le second bouton fait l'inverse.
  $('btn-copy').addEventListener('click', () => copyCurrent(Boolean(state.settings?.defangOnCopy)));
  $('btn-defang').addEventListener('click', () => copyCurrent(!state.settings?.defangOnCopy));

  $('btn-add-case').addEventListener('click', async () => {
    if (!state.detection.normalized) return setStatus('Analysez d\'abord une valeur.', 'error');
    const result = await addToCase([
      { type: state.detection.type, value: state.detection.normalized, origin: 'saisie manuelle' },
    ]);
    await refreshCase();
    setStatus(result.added ? 'Ajouté au dossier.' : 'Déjà présent dans le dossier.', result.added ? 'success' : 'info');
  });

  for (const tab of document.querySelectorAll('.tab')) {
    tab.addEventListener('click', () => selectTab(tab.id));
  }

  $('source-filter').addEventListener('input', (event) => {
    state.filter = event.target.value.trim().toLowerCase();
    renderPivots();
  });

  $('btn-open-top').addEventListener('click', () => openTopSources(3));

  $('btn-scan-page').addEventListener('click', scanPage);
  $('btn-scan-text').addEventListener('click', scanPastedText);
  $('btn-grant').addEventListener('click', async () => {
    const granted = await requestBroadHostAccess();
    setStatus(granted ? 'Accès accordé.' : 'Accès refusé.', granted ? 'success' : 'error');
    await refreshPermissionHint();
  });
  $('btn-select-all').addEventListener('click', toggleSelectAll);
  $('btn-add-selected').addEventListener('click', addSelectedToCase);

  $('case-select').addEventListener('change', async (event) => {
    await setActiveCase(event.target.value);
    await refreshCase();
  });
  $('btn-new-case').addEventListener('click', async () => {
    const name = prompt('Nom du dossier d\'enquête :', '');
    if (name === null) return;
    await createCase(name);
    await refreshCase();
    setStatus('Dossier créé.', 'success');
  });
  $('btn-rename-case').addEventListener('click', async () => {
    if (!state.activeCase) return;
    const name = prompt('Nouveau nom :', state.activeCase.name);
    if (!name) return;
    await updateCase(state.activeCase.id, { name });
    await refreshCase();
  });
  $('btn-delete-case').addEventListener('click', async () => {
    if (!state.activeCase) return;
    if (!confirm(`Supprimer définitivement « ${state.activeCase.name} » et ses ${state.activeCase.items.length} indicateurs ?`)) return;
    await deleteCase(state.activeCase.id);
    await refreshCase();
    setStatus('Dossier supprimé.', 'success');
  });

  let notesTimer = null;
  $('case-notes').addEventListener('input', (event) => {
    clearTimeout(notesTimer);
    const value = event.target.value;
    notesTimer = setTimeout(async () => {
      if (!state.activeCase) return;
      await updateCase(state.activeCase.id, { notes: value });
      state.activeCase.notes = value;
      setStatus('Notes enregistrées.', 'success');
    }, 500);
  });

  $('btn-export').addEventListener('click', () => exportCase(false));
  $('btn-copy-export').addEventListener('click', () => exportCase(true));

  $('btn-clear-history').addEventListener('click', async () => {
    await clearHistory();
    await refreshHistory();
    setStatus('Historique vidé.', 'success');
  });

  refreshPermissionHint();
}

/** Copie la valeur courante, neutralisée ou brute. */
async function copyCurrent(neutralised) {
  const raw = state.detection.normalized || $('query-input').value.trim();
  if (!raw) return setStatus('Aucune valeur à copier.', 'error');
  const value = neutralised ? defang(raw) : raw;
  const ok = await copyText(value);
  setStatus(ok ? `Copié : ${value}` : 'Copie refusée par le navigateur.', ok ? 'success' : 'error');
}

/** Le libellé du second bouton dépend du réglage de copie. */
function syncCopyButtons() {
  const neutralisedByDefault = Boolean(state.settings?.defangOnCopy);
  const alternate = $('btn-defang');
  alternate.textContent = neutralisedByDefault ? 'Copier brut' : 'Neutraliser';
  alternate.title = neutralisedByDefault
    ? 'Copier la valeur telle quelle'
    : 'Copier sous forme neutralisée (hxxp, [.])';
  $('btn-copy').title = neutralisedByDefault ? 'Copier (neutralisé)' : 'Copier la valeur';
}

function selectTab(tabId) {
  for (const tab of document.querySelectorAll('.tab')) {
    const selected = tab.id === tabId;
    tab.setAttribute('aria-selected', String(selected));
    $(tab.getAttribute('aria-controls')).hidden = !selected;
  }
  if (tabId === 'tab-history') refreshHistory();
}

/* ------------------------------------------------------------------ analyse */

async function analyze({ record = true } = {}) {
  const raw = $('query-input').value.trim();
  if (!raw) {
    setStatus('Saisissez une valeur à analyser.', 'error');
    return;
  }
  state.detection = record ? await call('analyze', { value: raw }) : detectType(raw);
  state.settings = await getSettings();
  updateTypeChip(state.detection);
  renderPivots();
  selectTab('tab-pivots');
  if (record) refreshHistory();
}

function updateTypeChip(detection) {
  const chip = $('type-chip');
  clear(chip);
  if (!detection.normalized) {
    chip.className = 'chip chip--muted';
    chip.textContent = 'Aucune valeur';
    return;
  }
  chip.className = 'chip';
  chip.textContent = `${iconFor(detection.type)} ${labelFor(detection.type)}`;

  const meta = $('query-meta');
  meta.querySelectorAll('[data-flag]').forEach((node) => node.remove());
  if (detection.private) {
    meta.insertBefore(
      el('span', { class: 'chip chip--warn', dataset: { flag: 'private' }, text: 'IP privée / réservée' }),
      chip.nextSibling,
    );
  }
  if (detection.value !== detection.normalized) {
    meta.insertBefore(
      el('span', {
        class: 'chip chip--muted',
        dataset: { flag: 'normalized' },
        title: 'Valeur normalisée (dé-neutralisée, minuscules…)',
        text: detection.normalized,
      }),
      chip.nextSibling,
    );
  }
}

/* ------------------------------------------------------------------- pivots */

function currentSources() {
  return sourcesFor(state.detection.type, {
    disabled: state.settings?.disabledSources ?? [],
    custom: state.settings?.customSources ?? [],
  });
}

function renderPivots() {
  const host = $('pivots');
  clear(host);

  if (!state.detection.normalized) {
    host.append(el('div', { class: 'empty', text: 'Analysez une valeur pour voir les pivots disponibles.' }));
    return;
  }

  state.sources = currentSources();
  const filtered = state.filter
    ? state.sources.filter((source) => source.name.toLowerCase().includes(state.filter) || source.category.includes(state.filter))
    : state.sources;

  if (!filtered.length) {
    host.append(el('div', { class: 'empty', text: 'Aucune source pour ce type (ou tout est filtré / désactivé).' }));
    return;
  }

  for (const group of groupByCategory(filtered)) {
    const body = el('div', { class: 'group__body' });
    for (const source of group.items) {
      const url = buildUrl(source, state.detection.normalized, state.detection.type);
      body.append(
        el('button', {
          class: 'btn source',
          text: source.name,
          title: source.note ? `${source.note}\n${url ?? ''}` : url ?? '',
          dataset: { custom: String(Boolean(source.custom)) },
          disabled: !url,
          onclick: () => openSource(source),
        }),
      );
    }
    host.append(
      el('div', { class: 'group' }, [
        el('div', { class: 'group__header' }, [
          el('span', { text: `${group.icon} ${group.label}` }),
          el('span', { class: 'topbar__spacer' }),
          el('span', { text: String(group.items.length) }),
        ]),
        body,
      ]),
    );
  }
}

async function openSource(source) {
  const url = buildUrl(source, state.detection.normalized, state.detection.type);
  if (!url) return setStatus('URL impossible à construire pour cette source.', 'error');
  await chrome.tabs.create({ url, active: false });
  setStatus(`Ouvert : ${source.name}`, 'success');
}

async function openTopSources(count) {
  if (!state.detection.normalized) return setStatus('Analysez d\'abord une valeur.', 'error');
  const sources = currentSources().slice(0, count);
  const urls = sources.map((source) => buildUrl(source, state.detection.normalized, state.detection.type)).filter(Boolean);
  const { opened } = await call('openUrls', { urls });
  setStatus(`${opened} onglet(s) ouvert(s).`, 'success');
}

/* --------------------------------------------------------------- extraction */

async function refreshPermissionHint() {
  const granted = await hasBroadHostAccess();
  $('extract-permission-hint').hidden = granted;
}

async function scanPage() {
  setStatus('Analyse de la page…', 'info', true);
  try {
    const result = await call('extractPage');
    if (result?.error) {
      setStatus(result.error, 'error', true);
      await refreshPermissionHint();
      return;
    }
    showExtraction(result.entities, `${result.title} — ${result.counts.links} liens${result.truncated ? ', page tronquée' : ''}`);
  } catch (error) {
    setStatus(String(error.message ?? error), 'error', true);
  }
}

async function scanPastedText() {
  const text = $('paste-area').value;
  if (!text.trim()) return setStatus('Collez d\'abord du texte.', 'error');
  const result = await call('extractText', { text });
  showExtraction(result.entities, 'texte collé');
}

function showExtraction(entities, origin) {
  state.extraction = { entities, origin };
  state.selected = new Set();
  $('extract-actions').hidden = entities.length === 0;
  $('extract-summary').textContent = `${entities.length} indicateur(s) — ${origin}`;
  renderExtraction();
  selectTab('tab-extract');
  setStatus(entities.length ? `${entities.length} indicateur(s) trouvé(s).` : 'Aucun indicateur trouvé.', entities.length ? 'success' : 'info');
}

function renderExtraction() {
  const host = $('extract-results');
  clear(host);
  if (!state.extraction?.entities?.length) {
    host.append(el('div', { class: 'empty', text: 'Aucun résultat. Lancez une analyse de page ou collez du texte.' }));
    return;
  }

  const byType = new Map();
  for (const entity of state.extraction.entities) {
    if (!byType.has(entity.type)) byType.set(entity.type, []);
    byType.get(entity.type).push(entity);
  }

  for (const [type, entities] of [...byType.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const list = el('ul', { class: 'list' });
    for (const entity of entities) {
      const key = `${entity.type}:${entity.value}`;
      const checkbox = el('input', {
        type: 'checkbox',
        'aria-label': `Sélectionner ${entity.value}`,
        onchange: (event) => {
          if (event.target.checked) state.selected.add(key);
          else state.selected.delete(key);
        },
      });
      checkbox.checked = state.selected.has(key);
      list.append(
        el('li', { class: 'list__item' }, [
          checkbox,
          el('span', { class: 'list__value', text: entity.value }),
          entity.count > 1 ? el('span', { class: 'list__meta', text: `×${entity.count}` }) : null,
          entity.derived ? el('span', { class: 'list__meta', title: 'Déduit d\'une URL ou d\'un e-mail', text: 'déduit' }) : null,
          el('button', {
            class: 'btn btn--sm btn--ghost',
            text: '⤴',
            title: 'Analyser cette valeur',
            onclick: () => {
              $('query-input').value = entity.value;
              analyze();
            },
          }),
        ]),
      );
    }

    host.append(
      el('div', { class: 'group' }, [
        el('div', { class: 'group__header' }, [
          el('span', { text: `${iconFor(type)} ${labelFor(type)}` }),
          el('span', { class: 'topbar__spacer' }),
          el('span', { text: String(entities.length) }),
        ]),
        list,
      ]),
    );
  }
}

function toggleSelectAll() {
  const all = state.extraction?.entities ?? [];
  const everySelected = all.length > 0 && all.every((entity) => state.selected.has(`${entity.type}:${entity.value}`));
  state.selected = everySelected ? new Set() : new Set(all.map((entity) => `${entity.type}:${entity.value}`));
  renderExtraction();
}

async function addSelectedToCase() {
  const chosen = (state.extraction?.entities ?? []).filter((entity) => state.selected.has(`${entity.type}:${entity.value}`));
  if (!chosen.length) return setStatus('Sélectionnez au moins un indicateur.', 'error');
  const result = await addToCase(
    chosen.map((entity) => ({ type: entity.type, value: entity.value, origin: state.extraction.origin })),
  );
  await refreshCase();
  setStatus(`${result.added} ajouté(s), ${result.skipped} déjà présent(s).`, 'success');
}

/* ------------------------------------------------------------------ dossier */

async function refreshCase() {
  const cases = await listCases();
  if (!cases.length) await createCase('Enquête par défaut');
  const activeId = (await getActiveCaseId()) ?? (await ensureActiveCase()).id;
  state.activeCase = (await getCase(activeId)) ?? (await ensureActiveCase());

  const select = $('case-select');
  clear(select);
  for (const record of await listCases()) {
    select.append(el('option', { value: record.id, text: `${record.name} (${record.items.length})` }));
  }
  select.value = state.activeCase.id;

  if (document.activeElement !== $('case-notes')) $('case-notes').value = state.activeCase.notes ?? '';
  $('case-count').textContent = String(state.activeCase.items.length);
  $('case-items-count').textContent = String(state.activeCase.items.length);

  renderCaseItems();
}

function renderCaseItems() {
  const host = $('case-items');
  clear(host);
  const items = state.activeCase?.items ?? [];
  if (!items.length) {
    host.append(el('li', { class: 'list__item' }, [el('span', { class: 'hint', text: 'Dossier vide — ajoutez des indicateurs depuis les onglets Pivots ou Extraction.' })]));
    return;
  }

  for (const item of [...items].sort((a, b) => b.addedAt - a.addedAt)) {
    host.append(
      el('li', { class: 'list__item' }, [
        el('span', { class: 'type-tag', text: labelFor(item.type) }),
        el('span', { class: 'list__value', text: item.value, title: item.origin ? `Origine : ${item.origin}` : '' }),
        el('button', {
          class: 'btn btn--sm btn--ghost',
          text: '⤴',
          title: 'Analyser',
          onclick: () => {
            $('query-input').value = item.value;
            analyze();
          },
        }),
        el('button', {
          class: 'btn btn--sm btn--ghost',
          text: '✎',
          title: 'Annoter',
          onclick: async () => {
            const note = prompt('Note :', item.note ?? '');
            if (note === null) return;
            const updated = state.activeCase.items.map((entry) => (entry.id === item.id ? { ...entry, note } : entry));
            await updateCase(state.activeCase.id, { items: updated });
            await refreshCase();
          },
        }),
        el('button', {
          class: 'btn btn--sm btn--ghost',
          text: '✕',
          title: 'Retirer',
          onclick: async () => {
            await removeFromCase(item.id, state.activeCase.id);
            await refreshCase();
          },
        }),
      ]),
    );
  }
}

async function exportCase(toClipboard) {
  if (!state.activeCase) return;
  const format = $('export-format').value;
  const definition = EXPORT_FORMATS[format];
  const content = definition.build(state.activeCase);
  if (toClipboard) {
    const ok = await copyText(content);
    return setStatus(ok ? `${definition.label} copié.` : 'Copie refusée.', ok ? 'success' : 'error');
  }
  downloadText(fileNameFor(state.activeCase, format), content, definition.mime);
  setStatus(`Export ${definition.label} téléchargé.`, 'success');
}

/* --------------------------------------------------------------- historique */

async function refreshHistory() {
  const host = $('history-list');
  clear(host);
  const history = await getHistory();
  if (!history.length) {
    host.append(el('li', { class: 'list__item' }, [el('span', { class: 'hint', text: 'Aucune recherche enregistrée.' })]));
    return;
  }
  for (const entry of history) {
    host.append(
      el('li', { class: 'list__item' }, [
        el('span', { class: 'type-tag', text: labelFor(entry.type) }),
        el('button', {
          class: 'btn btn--ghost list__value',
          text: entry.value,
          onclick: () => {
            $('query-input').value = entry.value;
            analyze();
          },
        }),
        el('span', { class: 'list__meta', text: shortDate(entry.at) }),
      ]),
    );
  }
}

init().catch((error) => setStatus(String(error.message ?? error), 'error', true));
