#!/usr/bin/env node
/**
 * Test de fumée : charge réellement l'extension construite dans Chromium et
 * vérifie que le service worker démarre et que les trois pages fonctionnent.
 *
 * Playwright est facultatif : s'il est absent, le script se contente de le
 * signaler et sort en succès (les tests unitaires, eux, restent obligatoires).
 *
 * Usage : node scripts/build.mjs && node scripts/smoke.mjs
 */
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXTENSION = join(ROOT, 'dist', 'chrome');

/** Charge Playwright depuis le projet, sinon depuis l'installation globale. */
async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    /* pas de dépendance locale : on tente l'installation globale */
  }
  try {
    const { execFileSync } = await import('node:child_process');
    const { pathToFileURL } = await import('node:url');
    const globalRoot = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
    return await import(pathToFileURL(join(globalRoot, 'playwright', 'index.js')).href);
  } catch {
    return null;
  }
}

const playwright = await loadPlaywright();
if (!playwright) {
  console.log('ℹ Playwright absent — test de fumée ignoré (npm i -D playwright pour l\'activer).');
  process.exit(0);
}
// Selon le mode de résolution, Playwright s'expose en export nommé ou par défaut.
const { chromium } = playwright.chromium ? playwright : playwright.default;

if (!existsSync(EXTENSION)) {
  console.error('✗ dist/chrome introuvable : lancez d\'abord `npm run build`.');
  process.exit(1);
}

const profile = mkdtempSync(join(tmpdir(), 'argus-profile-'));
const failures = [];
const check = (label, condition) => {
  if (condition) console.log(`  ✓ ${label}`);
  else {
    console.error(`  ✗ ${label}`);
    failures.push(label);
  }
};

// `channel: 'chromium'` sélectionne le nouveau mode headless, seul à charger
// les extensions MV3 ; on retombe sur le mode par défaut si le canal manque.
const launchOptions = {
  headless: true,
  args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
};

let context;
try {
  context = await chromium.launchPersistentContext(profile, { ...launchOptions, channel: 'chromium' });
} catch {
  context = await chromium.launchPersistentContext(profile, launchOptions);
}

try {
  // Le service worker MV3 démarre à la demande.
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15_000 });
  const extensionId = new URL(worker.url()).host;
  check(`service worker enregistré (${extensionId})`, Boolean(extensionId));

  // Note : `worker.evaluate` s'exécute dans un contexte isolé où les API
  // `chrome.*` ne sont pas exposées. On valide donc le worker par ses effets
  // observables (réponse aux messages, écriture en stockage) plutôt que par
  // introspection.

  /* -------------------------------------------------------------- popup -- */
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
  await popup.fill('#query-input', '8.8.8.8');
  await popup.waitForFunction(() => document.getElementById('type-chip').textContent.includes('IPv4'));
  check('popup : type détecté', (await popup.textContent('#type-chip')).includes('IPv4'));
  const quickCount = await popup.locator('#quick .source').count();
  check(`popup : pivots rapides proposés (${quickCount})`, quickCount > 0);

  /* -------------------------------------------------------- panneau ------ */
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/src/sidepanel/panel.html`);

  // Aller-retour complet avec le service worker (routage des messages).
  const detection = await panel.evaluate(
    () =>
      new Promise((done) =>
        chrome.runtime.sendMessage({ type: 'analyze', payload: { value: 'hxxps://c2[.]mauvais[.]xyz/a' } }, done),
      ),
  );
  check(
    'service worker : analyse d\'une URL défangée',
    detection?.ok && detection.result.type === 'url' && detection.result.normalized === 'https://c2.mauvais.xyz/a',
  );

  // Effet observable du worker : l'analyse a été journalisée en stockage local.
  const history = await panel.evaluate(async () => (await chrome.storage.local.get('argus:history'))['argus:history'] ?? []);
  check(
    'service worker : historique persisté en storage.local',
    history.some((entry) => entry.value === 'https://c2.mauvais.xyz/a' && entry.type === 'url'),
  );

  const manifestName = await panel.evaluate(() => chrome.runtime.getManifest().name);
  check(`manifeste résolu et localisé (« ${manifestName} »)`, manifestName.startsWith('Argus'));

  await panel.fill('#query-input', 'exemple.com');
  await panel.click('#btn-analyze');
  await panel.waitForSelector('#pivots .group', { timeout: 10_000 });
  const groups = await panel.locator('#pivots .group').count();
  check(`panneau : groupes de pivots rendus (${groups})`, groups >= 3);

  // Extraction depuis un texte collé, de bout en bout.
  await panel.click('#tab-extract');
  await panel.fill(
    '#paste-area',
    'C2 hxxps://mechant[.]xyz/b, ip 185.199.108.153, hash d41d8cd98f00b204e9800998ecf8427e, contact a@b.fr',
  );
  await panel.click('#btn-scan-text');
  await panel.waitForSelector('#extract-results .group', { timeout: 10_000 });
  const extracted = await panel.locator('#extract-results .list__item').count();
  check(`panneau : indicateurs extraits du texte collé (${extracted})`, extracted >= 5);

  await panel.click('#btn-select-all');
  await panel.click('#btn-add-selected');
  await panel.waitForFunction(() => Number(document.getElementById('case-count').textContent) > 0, null, { timeout: 10_000 });
  const caseCount = Number(await panel.textContent('#case-count'));
  check(`panneau : indicateurs versés au dossier (${caseCount})`, caseCount >= 5);

  // Export Markdown en mémoire (sans téléchargement).
  const markdown = await panel.evaluate(async () => {
    const [{ toMarkdown }, { ensureActiveCase }] = await Promise.all([
      import('../lib/export.js'),
      import('../lib/storage.js'),
    ]);
    return toMarkdown(await ensureActiveCase());
  });
  check('panneau : rapport Markdown généré', markdown.includes('## Indicateurs') && markdown.includes('185.199.108.153'));

  /* -------------------------------------------------------------- options */
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/src/options/options.html`);
  await options.waitForSelector('#sources-grid label', { timeout: 10_000 });
  const sourceToggles = await options.locator('#sources-grid label').count();
  check(`options : catalogue de sources affiché (${sourceToggles})`, sourceToggles > 50);

  /* --------------------------------------------------- collecteur de page */
  // `collectPage` est sérialisée par Chrome avant injection : elle doit tourner
  // sans aucune fermeture. On l'exécute donc telle quelle dans une page tierce.
  const collectorSource = await panel.evaluate(async () => {
    const { collectPage } = await import('../content/collector.js');
    return collectPage.toString();
  });

  const sample = await context.newPage();
  await sample.setContent(`
    <html><head><meta name="generator" content="WordPress 6.5 sur srv-01.exemple.fr"></head>
    <body><!-- TODO: retirer la clé de test avant mise en ligne : admin@exemple.fr -->
    <p>Contact 8.8.8.8 et hxxps://mechant[.]xyz/a</p>
    <a href="https://autre.exemple.fr/page">lien</a></body></html>`);
  const collected = await sample.evaluate(
    (source) => new Function(`return (${source})()`)(),
    collectorSource,
  );
  check(
    'collecteur : texte, liens, métadonnées et commentaires HTML récoltés',
    collected.text.includes('8.8.8.8') &&
      collected.links.some((link) => link.includes('autre.exemple.fr')) &&
      collected.metas.some((meta) => meta.includes('srv-01.exemple.fr')) &&
      collected.comments.some((comment) => comment.includes('admin@exemple.fr')),
  );

  // Le même moteur d'extraction que le service worker, appliqué à la récolte.
  const fromPage = await panel.evaluate(async (page) => {
    const { extractEntities } = await import('../lib/detectors.js');
    return extractEntities([page.text, page.links.join('\n'), page.metas.join('\n'), page.comments.join('\n')].join('\n'));
  }, collected);
  const collectedValues = new Set(fromPage.map((entity) => `${entity.type}:${entity.value}`));
  check(
    'pipeline complet : indicateurs extraits de la page collectée',
    ['ipv4:8.8.8.8', 'url:https://mechant.xyz/a', 'email:admin@exemple.fr', 'domain:autre.exemple.fr', 'domain:srv-01.exemple.fr']
      .every((expected) => collectedValues.has(expected)),
  );
  await sample.close();

  /* ------------------------------------------- dégradation sans permission */
  // Sans autorisation d'hôte ni gesture `activeTab`, l'analyse de page doit
  // échouer proprement (message lisible) plutôt que lever une exception.
  const target = await context.newPage();
  await target.goto('data:text/html,<p>contact@exemple.fr 8.8.8.8</p>');
  await target.bringToFront();
  const denied = await panel.evaluate(
    () => new Promise((done) => chrome.runtime.sendMessage({ type: 'extractPage', payload: {} }, done)),
  );
  check(
    'analyse de page sans permission : erreur explicite, pas de plantage',
    denied?.ok === true && typeof denied.result?.error === 'string' && denied.result.error.length > 0,
  );
  await target.close();

  if (process.env.ARGUS_SMOKE_SHOTS) {
    await panel.setViewportSize({ width: 420, height: 900 });
    await panel.screenshot({ path: join(ROOT, 'dist', 'capture-panneau.png'), fullPage: true });
    await options.screenshot({ path: join(ROOT, 'dist', 'capture-options.png'), fullPage: true });
    console.log('  · captures écrites dans dist/');
  }

  const consoleErrors = [];
  for (const page of [popup, panel, options]) page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(`${page.url()} : ${message.text()}`);
  });
  await panel.click('#tab-case');
  await panel.click('#tab-history');
  await panel.waitForTimeout(300);
  check('aucune erreur console pendant la navigation', consoleErrors.length === 0);
  for (const error of consoleErrors) console.error(`      ${error}`);
} finally {
  await context.close();
  rmSync(profile, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`\n✗ ${failures.length} vérification(s) en échec.`);
  process.exit(1);
}
console.log('\n✓ Test de fumée passé : l\'extension se charge et fonctionne dans Chromium.');
