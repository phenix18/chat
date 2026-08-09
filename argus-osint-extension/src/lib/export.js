/**
 * Export d'un dossier d'enquête : Markdown, CSV, JSON, liste d'IOC neutralisés
 * et paquet STIX 2.1 (pour réinjection dans une plateforme CTI type MISP/OpenCTI).
 *
 * Module pur : aucune dépendance à l'API `chrome`, testable sous Node.
 */
import { labelFor } from './detectors.js';
import { defang } from './patterns.js';

const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

const isoDate = (value) => new Date(value ?? Date.now()).toISOString();

/** Regroupe les éléments d'un dossier par type d'entité. */
export function groupItems(items) {
  const groups = new Map();
  for (const item of items ?? []) {
    if (!groups.has(item.type)) groups.set(item.type, []);
    groups.get(item.type).push(item);
  }
  return [...groups.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
}

/* -------------------------------------------------------------- Markdown --- */

/** Rapport d'enquête lisible, prêt à coller dans un ticket ou un compte rendu. */
export function toMarkdown(record) {
  const created = new Date(record.createdAt ?? Date.now()).toLocaleString('fr-FR');
  const updated = new Date(record.updatedAt ?? Date.now()).toLocaleString('fr-FR');
  const lines = [
    `# ${record.name}`,
    '',
    `- **Créé le** : ${created}`,
    `- **Dernière modification** : ${updated}`,
    `- **Indicateurs** : ${record.items?.length ?? 0}`,
    '',
  ];

  if (record.notes?.trim()) {
    lines.push('## Notes', '', record.notes.trim(), '');
  }

  lines.push('## Indicateurs', '');
  const groups = groupItems(record.items);
  if (!groups.length) {
    lines.push('_Aucun indicateur enregistré._', '');
  }
  for (const [type, items] of groups) {
    lines.push(`### ${labelFor(type)} (${items.length})`, '', '| Valeur | Origine | Note | Ajouté le |', '|---|---|---|---|');
    for (const item of items) {
      lines.push(
        `| \`${item.value}\` | ${escapeCell(item.origin)} | ${escapeCell(item.note)} | ${new Date(item.addedAt ?? Date.now()).toLocaleString('fr-FR')} |`,
      );
    }
    lines.push('');
  }

  lines.push('---', '', `_Rapport généré par Argus — ${new Date().toLocaleString('fr-FR')}_`);
  return lines.join('\n');
}

function escapeCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
}

/* ------------------------------------------------------------------- CSV --- */

const CSV_COLUMNS = ['type', 'valeur', 'origine', 'note', 'etiquettes', 'ajoute_le'];

export function toCsv(record) {
  const rows = [CSV_COLUMNS.join(',')];
  for (const item of record.items ?? []) {
    rows.push(
      [
        item.type,
        item.value,
        item.origin ?? '',
        item.note ?? '',
        (item.tags ?? []).join(' '),
        isoDate(item.addedAt),
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return rows.join('\r\n');
}

function csvCell(value) {
  const text = String(value ?? '');
  // Neutralise l'injection de formule dans un tableur.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/* ------------------------------------------------------------------ JSON --- */

export function toJson(record) {
  return JSON.stringify(
    {
      format: 'argus-case',
      version: 1,
      exportedAt: isoDate(),
      case: record,
    },
    null,
    2,
  );
}

/* ------------------------------------------------- liste d'IOC neutralisés --- */

/** Liste texte, un indicateur par ligne, neutralisée pour un partage sûr. */
export function toDefangedList(record) {
  return groupItems(record.items)
    .map(([type, items]) => [`# ${labelFor(type)}`, ...items.map((item) => defang(item.value))].join('\n'))
    .join('\n\n');
}

/* ------------------------------------------------------------- STIX 2.1 --- */

const STIX_PATTERNS = {
  ipv4: (v) => `[ipv4-addr:value = '${v}']`,
  ipv6: (v) => `[ipv6-addr:value = '${v}']`,
  cidr: (v) => `[ipv4-addr:value = '${v}']`,
  domain: (v) => `[domain-name:value = '${v}']`,
  onion: (v) => `[domain-name:value = '${v}']`,
  url: (v) => `[url:value = '${v}']`,
  email: (v) => `[email-addr:value = '${v}']`,
  mac: (v) => `[mac-addr:value = '${v}']`,
  md5: (v) => `[file:hashes.'MD5' = '${v}']`,
  sha1: (v) => `[file:hashes.'SHA-1' = '${v}']`,
  sha256: (v) => `[file:hashes.'SHA-256' = '${v}']`,
  sha512: (v) => `[file:hashes.'SHA-512' = '${v}']`,
  btc: (v) => `[cryptocurrency-wallet:value = '${v}']`,
  eth: (v) => `[cryptocurrency-wallet:value = '${v}']`,
  xmr: (v) => `[cryptocurrency-wallet:value = '${v}']`,
};

/** Types exportables en STIX (les autres sont ignorés, faute de motif normalisé). */
export const STIX_SUPPORTED_TYPES = Object.keys(STIX_PATTERNS);

/**
 * Paquet STIX 2.1 (`bundle`) contenant un `indicator` par entité exportable.
 * Les valeurs sont échappées pour rester dans un motif STIX valide.
 */
export function toStix(record) {
  const now = isoDate();
  const objects = [];

  const identity = {
    type: 'identity',
    spec_version: '2.1',
    id: `identity--${uid()}`,
    created: now,
    modified: now,
    name: 'Argus OSINT Extension',
    identity_class: 'system',
  };
  objects.push(identity);

  for (const item of record.items ?? []) {
    const builder = STIX_PATTERNS[item.type];
    if (!builder) continue;
    const value = String(item.value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    objects.push({
      type: 'indicator',
      spec_version: '2.1',
      id: `indicator--${uid()}`,
      created_by_ref: identity.id,
      created: isoDate(item.addedAt),
      modified: isoDate(item.addedAt),
      name: `${labelFor(item.type)} ${item.value}`,
      description: item.note || undefined,
      indicator_types: ['unknown'],
      pattern: builder(value),
      pattern_type: 'stix',
      valid_from: isoDate(item.addedAt),
      labels: item.tags?.length ? item.tags : undefined,
    });
  }

  return JSON.stringify({ type: 'bundle', id: `bundle--${uid()}`, objects }, null, 2);
}

/* --------------------------------------------------------------- fabrique --- */

export const EXPORT_FORMATS = {
  markdown: { label: 'Rapport Markdown', extension: 'md', mime: 'text/markdown', build: toMarkdown },
  csv: { label: 'Tableur CSV', extension: 'csv', mime: 'text/csv', build: toCsv },
  json: { label: 'JSON (complet)', extension: 'json', mime: 'application/json', build: toJson },
  stix: { label: 'STIX 2.1', extension: 'json', mime: 'application/json', build: toStix },
  iocs: { label: 'IOC neutralisés', extension: 'txt', mime: 'text/plain', build: toDefangedList },
};

/** Nom de fichier sûr pour un dossier et un format donnés. */
export function fileNameFor(record, format) {
  const slug = String(record?.name ?? 'enquete')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 60) || 'enquete';
  const stamp = new Date().toISOString().slice(0, 10);
  return `argus-${slug}-${stamp}.${EXPORT_FORMATS[format]?.extension ?? 'txt'}`;
}
