#!/usr/bin/env node
/**
 * Vérifications statiques, sans dépendance externe :
 *  1. syntaxe de tous les fichiers JavaScript ;
 *  2. cohérence du manifeste (fichiers référencés, icônes, clés __MSG_) ;
 *  3. intégrité des locales (mêmes clés partout) ;
 *  4. conformité CSP des pages (aucun script ni gestionnaire d'évènement en ligne) ;
 *  5. cibles des `src`/`href` réellement présentes sur le disque.
 *
 * Usage : node scripts/check.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];
const notes = [];

const fail = (message) => problems.push(message);
const rel = (path) => relative(ROOT, path);

/** Parcourt récursivement un dossier en ignorant les artefacts de build. */
function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (['node_modules', 'dist', '.git'].includes(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = walk(ROOT);

/* ------------------------------------------------------- 1. syntaxe JS --- */

const scripts = files.filter((file) => /\.(js|mjs)$/.test(file));
for (const file of scripts) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    fail(`Syntaxe invalide dans ${rel(file)} :\n${error.stderr?.toString().trim()}`);
  }
}
notes.push(`${scripts.length} fichiers JavaScript analysés`);

/* --------------------------------------------------------- 2. manifeste --- */

const manifestPath = join(ROOT, 'manifest.json');
let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch (error) {
  fail(`manifest.json illisible : ${error.message}`);
}

if (manifest) {
  if (manifest.manifest_version !== 3) fail('Le manifeste doit être en version 3.');
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) fail(`Version invalide : ${manifest.version}`);

  const referenced = [
    manifest.background?.service_worker,
    manifest.side_panel?.default_path,
    manifest.options_ui?.page,
    manifest.action?.default_popup,
    ...Object.values(manifest.icons ?? {}),
    ...Object.values(manifest.action?.default_icon ?? {}),
  ].filter(Boolean);

  for (const target of referenced) {
    if (!existsSync(join(ROOT, target))) fail(`Fichier référencé par le manifeste et absent : ${target}`);
  }

  if (manifest.background && manifest.background.type !== 'module') {
    fail('Le service worker utilise des imports ES : "type": "module" est obligatoire.');
  }

  const declared = new Set(manifest.permissions ?? []);
  for (const required of ['storage', 'scripting', 'contextMenus', 'sidePanel', 'activeTab']) {
    if (!declared.has(required)) fail(`Permission manquante dans le manifeste : ${required}`);
  }
  if ((manifest.host_permissions ?? []).length) {
    fail('host_permissions large : Argus doit rester en accès optionnel (optional_host_permissions).');
  }
}

/* ---------------------------------------------------------- 3. locales --- */

const localesDir = join(ROOT, '_locales');
const messageKeys = new Map();
if (existsSync(localesDir)) {
  for (const locale of readdirSync(localesDir)) {
    const file = join(localesDir, locale, 'messages.json');
    if (!existsSync(file)) {
      fail(`Locale ${locale} sans messages.json`);
      continue;
    }
    try {
      messageKeys.set(locale, new Set(Object.keys(JSON.parse(readFileSync(file, 'utf8')))));
    } catch (error) {
      fail(`messages.json invalide pour ${locale} : ${error.message}`);
    }
  }

  const defaultLocale = manifest?.default_locale;
  if (defaultLocale && !messageKeys.has(defaultLocale)) fail(`default_locale « ${defaultLocale} » sans dossier de traduction`);

  const reference = messageKeys.get(defaultLocale) ?? messageKeys.values().next().value ?? new Set();
  for (const [locale, keys] of messageKeys) {
    for (const key of reference) if (!keys.has(key)) fail(`Clé « ${key} » absente de la locale ${locale}`);
    for (const key of keys) if (!reference.has(key)) fail(`Clé « ${key} » en trop dans la locale ${locale}`);
  }

  // Toute référence __MSG_x__ du manifeste doit exister.
  for (const match of JSON.stringify(manifest ?? {}).matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) {
    if (!reference.has(match[1])) fail(`Le manifeste référence __MSG_${match[1]}__ sans traduction`);
  }
  notes.push(`${messageKeys.size} locales vérifiées (${reference.size} clés)`);
}

/* -------------------------------------------- 4 & 5. pages HTML et CSP --- */

const pages = files.filter((file) => file.endsWith('.html'));
for (const file of pages) {
  const html = readFileSync(file, 'utf8');

  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const [, attrs, body] = match;
    if (!/\bsrc=/.test(attrs)) fail(`Script en ligne interdit par la CSP MV3 dans ${rel(file)}`);
    if (body.trim()) fail(`Corps de script en ligne dans ${rel(file)}`);
  }

  for (const match of html.matchAll(/\son[a-z]+\s*=\s*["']/gi)) {
    fail(`Gestionnaire d'évènement en ligne (${match[0].trim()}) interdit dans ${rel(file)}`);
  }

  for (const match of html.matchAll(/(?:src|href)\s*=\s*"([^"]+)"/gi)) {
    const target = match[1];
    if (/^(https?:|data:|#|mailto:)/i.test(target)) continue;
    const resolved = resolve(dirname(file), target);
    if (!existsSync(resolved)) fail(`Ressource introuvable : ${target} (référencée par ${rel(file)})`);
  }
}
notes.push(`${pages.length} pages HTML vérifiées`);

/* ------------------------------------------------------------- rapport --- */

for (const note of notes) console.log(`  · ${note}`);

if (problems.length) {
  console.error(`\n✗ ${problems.length} problème(s) détecté(s) :\n`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log('\n✓ Vérifications passées.');
