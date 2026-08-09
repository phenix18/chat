/**
 * Page de réglages : comportement, extraction, catalogue de sources,
 * sources personnalisées et gestion des données locales.
 */
import { SOURCES, CATEGORIES } from '../lib/sources.js';
import { ENTITY_TYPES, labelFor } from '../lib/detectors.js';
import { getSettings, saveSettings, exportAll, importAll, purgeAll } from '../lib/storage.js';
import {
  el,
  clear,
  call,
  applyTheme,
  makeStatus,
  downloadText,
  hasBroadHostAccess,
  requestBroadHostAccess,
} from '../lib/ui.js';

const $ = (id) => document.getElementById(id);
const setStatus = makeStatus($('status'));

const BOOLEANS = ['contextMenuEnabled', 'historyEnabled', 'defangOnCopy', 'includeNoisy', 'includePrivateIps'];
const VALID_TYPES = new Set(Object.keys(ENTITY_TYPES));

let settings = null;
let filter = '';

/** Recopie les réglages courants dans le formulaire. */
function applySettingsToForm() {
  $('theme').value = settings.theme;
  $('maxBulkOpen').value = settings.maxBulkOpen;
  for (const key of BOOLEANS) $(key).checked = Boolean(settings[key]);
}

async function init() {
  settings = await getSettings();
  await applyTheme();
  applySettingsToForm();

  $('theme').addEventListener('change', async (event) => {
    settings = await saveSettings({ theme: event.target.value });
    await applyTheme();
    setStatus('Thème enregistré.', 'success');
  });

  $('maxBulkOpen').addEventListener('change', async (event) => {
    const value = Math.min(30, Math.max(1, Number(event.target.value) || 8));
    event.target.value = value;
    settings = await saveSettings({ maxBulkOpen: value });
    setStatus('Enregistré.', 'success');
  });

  for (const key of BOOLEANS) {
    $(key).addEventListener('change', async (event) => {
      settings = await saveSettings({ [key]: event.target.checked });
      if (key === 'contextMenuEnabled') await call('rebuildMenus').catch(() => {});
      setStatus('Enregistré.', 'success');
    });
  }

  $('sources-filter').addEventListener('input', (event) => {
    filter = event.target.value.trim().toLowerCase();
    renderSources();
  });
  $('btn-enable-all').addEventListener('click', () => setAllSources(true));
  $('btn-disable-all').addEventListener('click', () => setAllSources(false));

  $('btn-grant').addEventListener('click', async () => {
    const granted = await requestBroadHostAccess();
    setStatus(granted ? 'Accès accordé.' : 'Accès refusé.', granted ? 'success' : 'error');
    await refreshPermissionState();
  });
  $('btn-revoke').addEventListener('click', async () => {
    await chrome.permissions.remove({ origins: ['http://*/*', 'https://*/*'] }).catch(() => {});
    await refreshPermissionState();
    setStatus('Accès révoqué.', 'success');
  });

  $('btn-add-custom').addEventListener('click', addCustomSource);
  $('btn-backup').addEventListener('click', backup);
  $('btn-restore').addEventListener('click', () => $('restore-file').click());
  $('restore-file').addEventListener('change', restore);
  $('btn-purge').addEventListener('click', purge);

  renderSources();
  renderCustomSources();
  await refreshPermissionState();
}

/* -------------------------------------------------------------- permissions */

async function refreshPermissionState() {
  const granted = await hasBroadHostAccess();
  $('permission-state').textContent = granted
    ? '✅ Accès aux pages accordé : « Analyser la page » fonctionne sur tous les onglets.'
    : '⚠️ Accès limité à l\'onglet actif après un clic sur Argus (permission activeTab).';
  $('btn-grant').disabled = granted;
  $('btn-revoke').disabled = !granted;
}

/* ------------------------------------------------------------------ sources */

function renderSources() {
  const grid = $('sources-grid');
  clear(grid);
  const disabled = new Set(settings.disabledSources);

  const visible = SOURCES.filter(
    (source) =>
      !filter ||
      source.name.toLowerCase().includes(filter) ||
      source.category.includes(filter) ||
      (CATEGORIES[source.category]?.label ?? '').toLowerCase().includes(filter) ||
      source.types.some((type) => type.includes(filter) || labelFor(type).toLowerCase().includes(filter)),
  );

  $('sources-count').textContent = `${SOURCES.length - disabled.size}/${SOURCES.length} actives`;

  if (!visible.length) {
    grid.append(el('p', { class: 'hint', text: 'Aucune source ne correspond au filtre.' }));
    return;
  }

  for (const source of visible) {
    const checkbox = el('input', {
      type: 'checkbox',
      onchange: async (event) => {
        const next = new Set(settings.disabledSources);
        if (event.target.checked) next.delete(source.id);
        else next.add(source.id);
        settings = await saveSettings({ disabledSources: [...next] });
        $('sources-count').textContent = `${SOURCES.length - next.size}/${SOURCES.length} actives`;
      },
    });
    checkbox.checked = !disabled.has(source.id);
    grid.append(
      el('label', { title: `${CATEGORIES[source.category]?.label ?? source.category} — ${source.types.map(labelFor).join(', ')}` }, [
        checkbox,
        el('span', { text: source.name }),
      ]),
    );
  }
}

async function setAllSources(enabled) {
  settings = await saveSettings({ disabledSources: enabled ? [] : SOURCES.map((source) => source.id) });
  renderSources();
  setStatus(enabled ? 'Toutes les sources sont actives.' : 'Toutes les sources sont désactivées.', 'success');
}

/* ----------------------------------------------------- sources personnalisées */

function renderCustomSources() {
  const body = $('custom-body');
  clear(body);
  const custom = settings.customSources ?? [];
  if (!custom.length) {
    body.append(el('tr', {}, [el('td', { colspan: '4', class: 'hint', text: 'Aucune source personnalisée.' })]));
    return;
  }
  for (const source of custom) {
    body.append(
      el('tr', {}, [
        el('td', { text: source.name }),
        el('td', { text: source.types.map(labelFor).join(', ') }),
        el('td', {}, [el('code', { text: source.template })]),
        el('td', {}, [
          el('button', {
            class: 'btn btn--sm btn--danger',
            text: 'Retirer',
            onclick: async () => {
              settings = await saveSettings({
                customSources: (settings.customSources ?? []).filter((entry) => entry.id !== source.id),
              });
              renderCustomSources();
              setStatus('Source retirée.', 'success');
            },
          }),
        ]),
      ]),
    );
  }
}

async function addCustomSource() {
  const name = $('custom-name').value.trim();
  const template = $('custom-template').value.trim();
  const types = $('custom-types').value
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => VALID_TYPES.has(part));

  if (!name) return setStatus('Donnez un nom à la source.', 'error');
  if (!/^https?:\/\//i.test(template)) return setStatus('Le gabarit doit commencer par http:// ou https://', 'error');
  if (!template.includes('{q}') && !template.includes('{raw}')) return setStatus('Le gabarit doit contenir {q} ou {raw}.', 'error');
  if (!types.length) return setStatus(`Types inconnus. Valeurs acceptées : ${[...VALID_TYPES].join(', ')}`, 'error', true);

  const entry = {
    id: `custom-${Date.now().toString(36)}`,
    name,
    template,
    types,
    category: 'search',
  };
  settings = await saveSettings({ customSources: [...(settings.customSources ?? []), entry] });
  $('custom-name').value = '';
  $('custom-template').value = '';
  $('custom-types').value = '';
  renderCustomSources();
  setStatus('Source ajoutée.', 'success');
}

/* -------------------------------------------------------------------- données */

async function backup() {
  const payload = await exportAll();
  downloadText(`argus-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json');
  setStatus('Sauvegarde téléchargée.', 'success');
}

async function restore(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await file.text());
    await importAll(payload, { merge: true });
    settings = await getSettings();
    renderSources();
    renderCustomSources();
    setStatus('Sauvegarde importée (fusion).', 'success');
  } catch (error) {
    setStatus(`Import impossible : ${error.message}`, 'error', true);
  } finally {
    event.target.value = '';
  }
}

async function purge() {
  if (!confirm('Effacer tous les dossiers, réglages et l\'historique ? Cette action est irréversible.')) return;
  await purgeAll();
  // On rafraîchit l'affichage sans repasser par init() : les écouteurs sont
  // déjà en place et seraient sinon abonnés une seconde fois.
  settings = await getSettings();
  applySettingsToForm();
  await applyTheme();
  renderSources();
  renderCustomSources();
  setStatus('Toutes les données locales ont été effacées.', 'success');
}

init().catch((error) => setStatus(String(error.message ?? error), 'error', true));
