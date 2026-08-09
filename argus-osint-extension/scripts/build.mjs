#!/usr/bin/env node
/**
 * Construit les paquets distribuables dans `dist/` :
 *   dist/chrome/   — Chrome, Edge, Brave, Opera (MV3 + side panel)
 *   dist/firefox/  — Firefox (MV3 + sidebar_action, page d'arrière-plan module)
 * puis génère les archives .zip si l'outil `zip` est disponible.
 *
 * Aucune dépendance : simple copie et réécriture du manifeste.
 *
 * Usage : node scripts/build.mjs
 */
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const PAYLOAD = ['manifest.json', '_locales', 'src', 'LICENSE'];

const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'));

rmSync(DIST, { recursive: true, force: true });

/** Copie le contenu commun dans un dossier cible. */
function stage(target) {
  mkdirSync(target, { recursive: true });
  for (const entry of PAYLOAD) {
    const source = join(ROOT, entry);
    if (!existsSync(source)) continue;
    cpSync(source, join(target, entry), { recursive: true });
  }
}

/** Adapte le manifeste pour Gecko : sidebar au lieu du side panel. */
function firefoxManifest(base) {
  const output = structuredClone(base);
  delete output.minimum_chrome_version;
  delete output.side_panel;

  output.permissions = (output.permissions ?? []).filter((permission) => permission !== 'sidePanel');
  output.background = { scripts: [base.background.service_worker], type: 'module' };
  output.sidebar_action = {
    default_title: 'Argus',
    default_panel: base.side_panel.default_path,
    default_icon: base.icons,
  };
  output.browser_specific_settings = {
    gecko: {
      id: 'argus-osint@phenix18.github.io',
      strict_min_version: '115.0',
    },
  };
  return output;
}

const targets = [
  { name: 'chrome', manifest },
  { name: 'firefox', manifest: firefoxManifest(manifest) },
];

for (const target of targets) {
  const dir = join(DIST, target.name);
  stage(dir);
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(target.manifest, null, 2)}\n`);
  console.log(`✓ dist/${target.name}`);
}

/* ------------------------------------------------------------- archives --- */

let zipAvailable = true;
try {
  execFileSync('zip', ['-v'], { stdio: 'ignore' });
} catch {
  zipAvailable = false;
}

if (!zipAvailable) {
  console.log('\nℹ L\'outil `zip` est absent : les dossiers dist/ sont prêts, mais aucune archive n\'a été créée.');
  console.log('  Chrome accepte de toute façon un dossier via « Charger l\'extension non empaquetée ».');
} else {
  for (const target of targets) {
    const archive = join(DIST, `argus-${manifest.version}-${target.name}.zip`);
    execFileSync('zip', ['-r', '-q', '-X', archive, '.'], { cwd: join(DIST, target.name) });
    console.log(`✓ ${archive.replace(`${ROOT}/`, '')}`);
  }
}

console.log('\nChargement local :');
console.log('  Chrome  → chrome://extensions → mode développeur → « Charger l\'extension non empaquetée » → dist/chrome');
console.log('  Firefox → about:debugging#/runtime/this-firefox → « Charger un module temporaire » → dist/firefox/manifest.json');
