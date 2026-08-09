/**
 * Popup : point d'entrée rapide. Détecte le type saisi, propose les six
 * premiers pivots et renvoie vers le panneau pour le travail de fond.
 */
import { detectType, labelFor, iconFor } from '../lib/detectors.js';
import { sourcesFor, buildUrl } from '../lib/sources.js';
import { getSettings } from '../lib/storage.js';
import { el, clear, call, applyTheme, makeStatus } from '../lib/ui.js';

const $ = (id) => document.getElementById(id);
const setStatus = makeStatus($('status'));

let settings = null;
let detection = { type: 'text', value: '', normalized: '' };

async function init() {
  await applyTheme();
  settings = await getSettings();

  $('btn-options').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });

  $('query-input').addEventListener('input', onInput);
  $('query-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') openPanel();
  });

  $('btn-panel').addEventListener('click', openPanel);
  $('btn-scan').addEventListener('click', scanPage);

  // Pré-remplissage : dernière valeur analysée.
  const pending = await call('getPending').catch(() => null);
  if (pending?.rawValue) {
    $('query-input').value = pending.rawValue;
    onInput();
  }
  $('query-input').focus();
}

function onInput() {
  detection = detectType($('query-input').value);
  const chip = $('type-chip');
  chip.className = detection.normalized ? 'chip' : 'chip chip--muted';
  chip.textContent = detection.normalized ? `${iconFor(detection.type)} ${labelFor(detection.type)}` : 'Aucune valeur';
  renderQuick();
}

function renderQuick() {
  const host = $('quick');
  clear(host);
  if (!detection.normalized) {
    $('quick-group').hidden = true;
    return;
  }
  const sources = sourcesFor(detection.type, {
    disabled: settings.disabledSources,
    custom: settings.customSources,
  }).slice(0, 6);

  $('quick-group').hidden = sources.length === 0;
  for (const source of sources) {
    const url = buildUrl(source, detection.normalized, detection.type);
    host.append(
      el('button', {
        class: 'btn source',
        text: source.name,
        title: url ?? '',
        disabled: !url,
        onclick: async () => {
          await chrome.tabs.create({ url, active: false });
          await call('analyze', { value: detection.normalized }).catch(() => {});
          window.close();
        },
      }),
    );
  }
}

async function openPanel() {
  const value = $('query-input').value.trim();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (value) {
    await chrome.storage.session.set({
      'argus:pending': { value: detection.normalized, rawValue: value, type: detection.type, at: Date.now() },
    });
  }
  try {
    await chrome.sidePanel.open({ windowId: tab.windowId });
    chrome.runtime.sendMessage({ type: 'argus:pending-updated' }).catch(() => {});
    window.close();
  } catch {
    await chrome.tabs.create({ url: chrome.runtime.getURL('src/sidepanel/panel.html') });
    window.close();
  }
}

async function scanPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.storage.session.set({ 'argus:pending': { action: 'extract', at: Date.now() } });
  try {
    await chrome.sidePanel.open({ windowId: tab.windowId });
    chrome.runtime.sendMessage({ type: 'argus:pending-updated' }).catch(() => {});
  } catch {
    await chrome.tabs.create({ url: chrome.runtime.getURL('src/sidepanel/panel.html') });
  }
  window.close();
}

init().catch((error) => setStatus(String(error.message ?? error), 'error', true));
