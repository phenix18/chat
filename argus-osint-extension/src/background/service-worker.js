/**
 * Service worker (MV3) : menus contextuels, raccourcis clavier, routage des
 * messages et ouverture contrôlée des onglets de pivot.
 *
 * Principe : Argus n'émet **aucune** requête réseau de lui-même. Il se contente
 * d'ouvrir des onglets quand l'analyste le demande.
 */
import { detectType, extractEntities } from '../lib/detectors.js';
import { sourcesFor, buildUrl, SOURCES_BY_ID } from '../lib/sources.js';
import { getSettings, addHistory, addToCase, ensureActiveCase } from '../lib/storage.js';
import { collectPage } from '../content/collector.js';

const MENUS = {
  root: 'argus-root',
  analyze: 'argus-analyze',
  quick: 'argus-quick',
  addCase: 'argus-add-case',
  page: 'argus-page',
  link: 'argus-link',
  imageLens: 'argus-image-lens',
  imageYandex: 'argus-image-yandex',
  imageTineye: 'argus-image-tineye',
};

const PENDING_KEY = 'argus:pending';

/* ------------------------------------------------------------- installation */

chrome.runtime.onInstalled.addListener(async () => {
  await buildContextMenus();
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  } catch {
    /* sidePanel indisponible (navigateur ancien) : l'action reste un popup */
  }
});

chrome.runtime.onStartup?.addListener(() => {
  buildContextMenus();
});

async function buildContextMenus() {
  await chrome.contextMenus.removeAll();
  const settings = await getSettings();
  if (!settings.contextMenuEnabled) return;

  chrome.contextMenus.create({
    id: MENUS.root,
    title: 'Argus OSINT',
    contexts: ['selection', 'link', 'image', 'page'],
  });
  chrome.contextMenus.create({
    id: MENUS.analyze,
    parentId: MENUS.root,
    title: 'Analyser « %s »',
    contexts: ['selection'],
  });
  chrome.contextMenus.create({
    id: MENUS.quick,
    parentId: MENUS.root,
    title: 'Ouvrir les pivots principaux (3 onglets)',
    contexts: ['selection'],
  });
  chrome.contextMenus.create({
    id: MENUS.addCase,
    parentId: MENUS.root,
    title: 'Ajouter au dossier courant',
    contexts: ['selection'],
  });
  chrome.contextMenus.create({
    id: MENUS.link,
    parentId: MENUS.root,
    title: 'Analyser ce lien',
    contexts: ['link'],
  });
  chrome.contextMenus.create({
    id: MENUS.page,
    parentId: MENUS.root,
    title: 'Extraire les indicateurs de cette page',
    contexts: ['page', 'selection'],
  });
  chrome.contextMenus.create({
    id: MENUS.imageLens,
    parentId: MENUS.root,
    title: 'Image : recherche inversée (Google Lens)',
    contexts: ['image'],
  });
  chrome.contextMenus.create({
    id: MENUS.imageYandex,
    parentId: MENUS.root,
    title: 'Image : recherche inversée (Yandex)',
    contexts: ['image'],
  });
  chrome.contextMenus.create({
    id: MENUS.imageTineye,
    parentId: MENUS.root,
    title: 'Image : recherche inversée (TinEye)',
    contexts: ['image'],
  });
}

/* ------------------------------------------------------- menus contextuels */

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const selection = (info.selectionText || '').trim();

  switch (info.menuItemId) {
    case MENUS.analyze:
      await openPanelWith(selection, tab);
      break;

    case MENUS.link:
      await openPanelWith(info.linkUrl || '', tab);
      break;

    case MENUS.quick: {
      const detection = detectType(selection);
      const settings = await getSettings();
      const sources = sourcesFor(detection.type, {
        disabled: settings.disabledSources,
        custom: settings.customSources,
      }).slice(0, 3);
      await openUrls(sources.map((source) => buildUrl(source, detection.normalized, detection.type)), tab);
      await addHistory({ value: detection.normalized, type: detection.type });
      break;
    }

    case MENUS.addCase: {
      const detection = detectType(selection);
      const result = await addToCase([
        { type: detection.type, value: detection.normalized, origin: tab?.url ?? '' },
      ]);
      await notify(tab, result.added ? `Ajouté au dossier : ${detection.normalized}` : 'Déjà présent dans le dossier');
      break;
    }

    case MENUS.page:
      await openPanelWith('', tab, { action: 'extract' });
      break;

    case MENUS.imageLens:
      await openUrls([`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(info.srcUrl || '')}`], tab);
      break;

    case MENUS.imageYandex:
      await openUrls([`https://yandex.com/images/search?rpt=imageview&url=${encodeURIComponent(info.srcUrl || '')}`], tab);
      break;

    case MENUS.imageTineye:
      await openUrls([`https://tineye.com/search?url=${encodeURIComponent(info.srcUrl || '')}`], tab);
      break;

    default:
      break;
  }
});

/* ------------------------------------------------------- raccourcis clavier */

chrome.commands?.onCommand.addListener(async (command, tab) => {
  if (command === 'open-panel') {
    await openPanel(tab);
  } else if (command === 'extract-page') {
    await openPanelWith('', tab, { action: 'extract' });
  }
});

/* ------------------------------------------------------------- ouverture UI */

async function openPanel(tab) {
  const windowId = tab?.windowId ?? (await chrome.windows.getCurrent()).id;
  try {
    await chrome.sidePanel.open({ windowId });
  } catch {
    await chrome.tabs.create({ url: chrome.runtime.getURL('src/sidepanel/panel.html') });
  }
}

/** Prépare une requête pour le panneau puis l'ouvre. */
async function openPanelWith(value, tab, extra = {}) {
  const detection = value ? detectType(value) : null;
  await chrome.storage.session.set({
    [PENDING_KEY]: {
      value: detection?.normalized ?? '',
      rawValue: value,
      type: detection?.type ?? null,
      pageUrl: tab?.url ?? '',
      tabId: tab?.id ?? null,
      at: Date.now(),
      ...extra,
    },
  });
  await openPanel(tab);
  // Le panneau peut déjà être ouvert : on le réveille aussi par message.
  chrome.runtime.sendMessage({ type: 'argus:pending-updated' }).catch(() => {});
  if (detection) await addHistory({ value: detection.normalized, type: detection.type });
}

/* ------------------------------------------------------------ onglets pivot */

async function openUrls(urls, tab) {
  const settings = await getSettings();
  const clean = urls.filter(Boolean).slice(0, Math.max(1, settings.maxBulkOpen));
  let index = (tab?.index ?? 0) + 1;
  for (const url of clean) {
    await chrome.tabs.create({ url, active: false, index: index++, windowId: tab?.windowId });
  }
  return clean.length;
}

/** Message discret dans la page (pas de permission `notifications` requise). */
async function notify(tab, message) {
  if (!tab?.id) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (text) => {
        const node = document.createElement('div');
        node.textContent = text;
        node.style.cssText = [
          'position:fixed', 'z-index:2147483647', 'bottom:18px', 'right:18px',
          'background:#0f172a', 'color:#e2e8f0', 'padding:10px 14px',
          'border:1px solid #38bdf8', 'border-radius:10px', 'font:13px system-ui,sans-serif',
          'box-shadow:0 8px 24px rgba(0,0,0,.35)', 'max-width:320px',
        ].join(';');
        document.body.appendChild(node);
        setTimeout(() => node.remove(), 2600);
      },
      args: [message],
    });
  } catch {
    /* page protégée (chrome://, Web Store…) : on abandonne silencieusement */
  }
}

/* --------------------------------------------------------- routage messages */

const handlers = {
  async ping() {
    return { ok: true };
  },

  async getPending() {
    const stored = await chrome.storage.session.get([PENDING_KEY]);
    return stored[PENDING_KEY] ?? null;
  },

  async clearPending() {
    await chrome.storage.session.remove(PENDING_KEY);
    return { ok: true };
  },

  async analyze({ value }) {
    const detection = detectType(value);
    await addHistory({ value: detection.normalized, type: detection.type });
    return detection;
  },

  async openUrls({ urls }) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const opened = await openUrls(urls, tab);
    return { opened };
  },

  async openSource({ sourceId, value, type }) {
    const settings = await getSettings();
    const source =
      SOURCES_BY_ID.get(sourceId) ??
      sourcesFor(type, { disabled: [], custom: settings.customSources }).find((item) => item.id === sourceId);
    if (!source) return { error: 'Source inconnue' };
    const url = buildUrl(source, value, type);
    if (!url) return { error: 'URL invalide' };
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.tabs.create({ url, active: false, index: (tab?.index ?? 0) + 1 });
    await addHistory({ value, type });
    return { ok: true, url };
  },

  /** Extrait les indicateurs de l'onglet actif (ou de l'onglet fourni). */
  async extractPage({ tabId } = {}) {
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    const target = tabId ?? active?.id;
    if (!target) return { error: 'Aucun onglet actif' };

    let injection;
    try {
      [injection] = await chrome.scripting.executeScript({ target: { tabId: target }, func: collectPage });
    } catch (error) {
      return { error: `Page inaccessible : ${error?.message ?? 'permission refusée'}` };
    }

    const page = injection?.result;
    if (!page) return { error: 'Aucun contenu collecté' };

    const settings = await getSettings();
    const haystack = [page.text, page.links.join('\n'), page.metas.join('\n'), (page.comments ?? []).join('\n')].join('\n');
    const entities = extractEntities(haystack, {
      includeNoisy: settings.includeNoisy,
      includePrivateIps: settings.includePrivateIps,
    });

    return {
      url: page.url,
      title: page.title,
      truncated: page.truncated,
      counts: { links: page.links.length, metas: page.metas.length, comments: (page.comments ?? []).length },
      entities,
    };
  },

  /** Extraction sur un texte collé par l'analyste. */
  async extractText({ text }) {
    const settings = await getSettings();
    return {
      entities: extractEntities(text, {
        includeNoisy: settings.includeNoisy,
        includePrivateIps: settings.includePrivateIps,
      }),
    };
  },

  async addToCase({ entities, caseId }) {
    return addToCase(entities, caseId ?? null);
  },

  async currentCase() {
    return ensureActiveCase();
  },

  async rebuildMenus() {
    await buildContextMenus();
    return { ok: true };
  },
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handler = handlers[message?.type];
  if (!handler) return false;
  Promise.resolve(handler(message.payload ?? {}))
    .then((result) => sendResponse({ ok: true, result }))
    .catch((error) => sendResponse({ ok: false, error: String(error?.message ?? error) }));
  return true; // réponse asynchrone
});
