/**
 * Persistance locale (chrome.storage.local) : réglages, dossiers d'enquête,
 * historique. Aucune donnée ne quitte le navigateur.
 *
 * Un repli en mémoire permet d'utiliser le module hors extension (tests).
 */

const memory = new Map();

const backend = globalThis.chrome?.storage?.local
  ? {
      async get(keys) {
        return globalThis.chrome.storage.local.get(keys);
      },
      async set(items) {
        return globalThis.chrome.storage.local.set(items);
      },
      async remove(keys) {
        return globalThis.chrome.storage.local.remove(keys);
      },
    }
  : {
      async get(keys) {
        const names = Array.isArray(keys) ? keys : Object.keys(keys ?? {});
        const out = {};
        for (const name of names) if (memory.has(name)) out[name] = structuredClone(memory.get(name));
        return out;
      },
      async set(items) {
        for (const [key, value] of Object.entries(items)) memory.set(key, structuredClone(value));
      },
      async remove(keys) {
        for (const key of [].concat(keys)) memory.delete(key);
      },
    };

export const KEYS = {
  settings: 'argus:settings',
  cases: 'argus:cases',
  activeCase: 'argus:activeCase',
  history: 'argus:history',
};

export const DEFAULT_SETTINGS = {
  theme: 'auto',
  /** Identifiants de sources désactivées. */
  disabledSources: [],
  /** Sources maison : { id, name, types, template, category }. */
  customSources: [],
  /** Garde-fou : nombre max d'onglets ouverts par « tout ouvrir ». */
  maxBulkOpen: 8,
  /** Inclure téléphones, IBAN, coordonnées… lors de l'extraction. */
  includeNoisy: false,
  /** Conserver les IP privées / réservées. */
  includePrivateIps: false,
  /** Menu contextuel sur la sélection. */
  contextMenuEnabled: true,
  /** Enregistrer les recherches dans l'historique local. */
  historyEnabled: true,
  historyLimit: 300,
  /** Copier les indicateurs sous forme neutralisée (hxxp, [.]). */
  defangOnCopy: true,
};

const uid = () => (globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

/* ------------------------------------------------------------- réglages --- */

export async function getSettings() {
  const stored = await backend.get([KEYS.settings]);
  return { ...DEFAULT_SETTINGS, ...(stored[KEYS.settings] ?? {}) };
}

export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await backend.set({ [KEYS.settings]: next });
  return next;
}

/* -------------------------------------------------------------- dossiers --- */

/** @returns {Promise<Array<object>>} dossiers triés du plus récent au plus ancien */
export async function listCases() {
  const stored = await backend.get([KEYS.cases]);
  const cases = stored[KEYS.cases] ?? {};
  return Object.values(cases).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

async function readCases() {
  const stored = await backend.get([KEYS.cases]);
  return stored[KEYS.cases] ?? {};
}

async function writeCases(cases) {
  await backend.set({ [KEYS.cases]: cases });
}

export async function createCase(name) {
  const cases = await readCases();
  const now = Date.now();
  const record = {
    id: uid(),
    name: (name || '').trim() || `Enquête du ${new Date(now).toLocaleDateString('fr-FR')}`,
    createdAt: now,
    updatedAt: now,
    notes: '',
    items: [],
  };
  cases[record.id] = record;
  await writeCases(cases);
  await setActiveCase(record.id);
  return record;
}

export async function getCase(id) {
  if (!id) return null;
  const cases = await readCases();
  return cases[id] ?? null;
}

export async function updateCase(id, patch) {
  const cases = await readCases();
  const record = cases[id];
  if (!record) return null;
  const next = { ...record, ...patch, updatedAt: Date.now() };
  cases[id] = next;
  await writeCases(cases);
  return next;
}

export async function deleteCase(id) {
  const cases = await readCases();
  delete cases[id];
  await writeCases(cases);
  const active = await getActiveCaseId();
  if (active === id) {
    const remaining = Object.keys(cases);
    await setActiveCase(remaining[0] ?? null);
  }
}

export async function getActiveCaseId() {
  const stored = await backend.get([KEYS.activeCase]);
  return stored[KEYS.activeCase] ?? null;
}

export async function setActiveCase(id) {
  if (id === null) await backend.remove(KEYS.activeCase);
  else await backend.set({ [KEYS.activeCase]: id });
  return id;
}

/** Dossier courant, créé automatiquement s'il n'en existe aucun. */
export async function ensureActiveCase() {
  const id = await getActiveCaseId();
  const existing = await getCase(id);
  if (existing) return existing;
  const [first] = await listCases();
  if (first) {
    await setActiveCase(first.id);
    return first;
  }
  return createCase('Enquête par défaut');
}

/**
 * Ajoute des entités au dossier courant, en dédoublonnant sur (type, valeur).
 * @param {Array<{type:string,value:string,note?:string,origin?:string}>} entities
 * @returns {Promise<{added:number, skipped:number, case:object}>}
 */
export async function addToCase(entities, caseId = null) {
  const target = caseId ? await getCase(caseId) : await ensureActiveCase();
  if (!target) return { added: 0, skipped: 0, case: null };

  const seen = new Set(target.items.map((item) => `${item.type}:${item.value}`));
  let added = 0;
  let skipped = 0;

  for (const entity of entities) {
    const key = `${entity.type}:${entity.value}`;
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    target.items.push({
      id: uid(),
      type: entity.type,
      value: entity.value,
      note: entity.note ?? '',
      origin: entity.origin ?? '',
      tags: entity.tags ?? [],
      addedAt: Date.now(),
    });
    added += 1;
  }

  const saved = await updateCase(target.id, { items: target.items });
  return { added, skipped, case: saved };
}

export async function removeFromCase(itemId, caseId = null) {
  const target = caseId ? await getCase(caseId) : await ensureActiveCase();
  if (!target) return null;
  return updateCase(target.id, { items: target.items.filter((item) => item.id !== itemId) });
}

export async function updateCaseItem(itemId, patch, caseId = null) {
  const target = caseId ? await getCase(caseId) : await ensureActiveCase();
  if (!target) return null;
  const items = target.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item));
  return updateCase(target.id, { items });
}

/* ------------------------------------------------------------ historique --- */

export async function addHistory(entry) {
  const settings = await getSettings();
  if (!settings.historyEnabled) return [];
  const stored = await backend.get([KEYS.history]);
  const history = stored[KEYS.history] ?? [];
  const filtered = history.filter((item) => !(item.value === entry.value && item.type === entry.type));
  filtered.unshift({ ...entry, at: Date.now() });
  const trimmed = filtered.slice(0, settings.historyLimit);
  await backend.set({ [KEYS.history]: trimmed });
  return trimmed;
}

export async function getHistory() {
  const stored = await backend.get([KEYS.history]);
  return stored[KEYS.history] ?? [];
}

export async function clearHistory() {
  await backend.remove(KEYS.history);
}

/* --------------------------------------------------------- import/export --- */

export async function exportAll() {
  const stored = await backend.get([KEYS.settings, KEYS.cases, KEYS.activeCase, KEYS.history]);
  return {
    format: 'argus-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: stored,
  };
}

export async function importAll(payload, { merge = true } = {}) {
  if (payload?.format !== 'argus-backup') throw new Error('Format de sauvegarde inconnu');
  const incoming = payload.data ?? {};
  if (!merge) {
    await backend.set(incoming);
    return;
  }
  const current = await readCases();
  const merged = { ...current, ...(incoming[KEYS.cases] ?? {}) };
  await backend.set({
    [KEYS.cases]: merged,
    [KEYS.settings]: { ...(await getSettings()), ...(incoming[KEYS.settings] ?? {}) },
  });
}

export async function purgeAll() {
  await backend.remove(Object.values(KEYS));
}
