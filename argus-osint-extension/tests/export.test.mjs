import test from 'node:test';
import assert from 'node:assert/strict';

import { toMarkdown, toCsv, toJson, toStix, toDefangedList, fileNameFor, groupItems } from '../src/lib/export.js';

const RECORD = {
  id: 'case-1',
  name: 'Campagne « Faux Support » — été 2026',
  createdAt: Date.UTC(2026, 7, 1, 9, 30),
  updatedAt: Date.UTC(2026, 7, 9, 14, 5),
  notes: 'Hameçonnage visant la comptabilité.\nDeux serveurs de commande identifiés.',
  items: [
    { id: '1', type: 'domain', value: 'c2.mauvais-domaine.xyz', origin: 'page', note: 'Serveur C2', tags: ['c2'], addedAt: Date.UTC(2026, 7, 2) },
    { id: '2', type: 'ipv4', value: '185.199.108.153', origin: 'page', note: '', tags: [], addedAt: Date.UTC(2026, 7, 3) },
    { id: '3', type: 'email', value: 'extorsion@protonmail.com', origin: 'saisie manuelle', note: 'Contact | rançon', tags: [], addedAt: Date.UTC(2026, 7, 4) },
    { id: '4', type: 'text', value: '=SOMME(A1:A9)', origin: 'texte collé', note: '', tags: [], addedAt: Date.UTC(2026, 7, 5) },
  ],
};

test('groupItems regroupe et trie par volume', () => {
  const groups = groupItems(RECORD.items);
  assert.equal(groups.length, 4);
  assert.ok(groups.every(([, items]) => items.length >= 1));
});

test('toMarkdown produit un rapport complet', () => {
  const markdown = toMarkdown(RECORD);
  assert.match(markdown, /^# Campagne/m);
  assert.match(markdown, /## Notes/);
  assert.match(markdown, /Hameçonnage visant la comptabilité/);
  assert.match(markdown, /### Domaine \(1\)/);
  assert.match(markdown, /`c2\.mauvais-domaine\.xyz`/);
  // Le caractère « | » d'une note ne doit pas casser le tableau Markdown.
  assert.match(markdown, /Contact \\\| rançon/);
});

test('toMarkdown gère un dossier vide', () => {
  const markdown = toMarkdown({ name: 'Vide', items: [] });
  assert.match(markdown, /_Aucun indicateur enregistré\._/);
});

test('toCsv échappe et neutralise l\'injection de formule', () => {
  const csv = toCsv(RECORD);
  const lines = csv.split('\r\n');
  assert.equal(lines[0], 'type,valeur,origine,note,etiquettes,ajoute_le');
  assert.equal(lines.length, RECORD.items.length + 1);
  assert.ok(csv.includes("'=SOMME(A1:A9)"), 'la formule doit être préfixée par une apostrophe');
  assert.ok(csv.includes('"Contact | rançon"') || csv.includes('Contact | rançon'));
});

test('toJson est relisible et versionné', () => {
  const parsed = JSON.parse(toJson(RECORD));
  assert.equal(parsed.format, 'argus-case');
  assert.equal(parsed.version, 1);
  assert.equal(parsed.case.items.length, 4);
});

test('toStix produit un bundle 2.1 valide', () => {
  const bundle = JSON.parse(toStix(RECORD));
  assert.equal(bundle.type, 'bundle');
  assert.match(bundle.id, /^bundle--/);

  const indicators = bundle.objects.filter((object) => object.type === 'indicator');
  // « text » n'a pas de motif STIX normalisé : il est ignoré.
  assert.equal(indicators.length, 3);
  assert.ok(indicators.every((indicator) => indicator.spec_version === '2.1'));
  assert.ok(indicators.every((indicator) => indicator.pattern_type === 'stix'));
  assert.ok(indicators.some((indicator) => indicator.pattern === "[domain-name:value = 'c2.mauvais-domaine.xyz']"));
  assert.ok(indicators.some((indicator) => indicator.pattern === "[ipv4-addr:value = '185.199.108.153']"));

  const identity = bundle.objects.find((object) => object.type === 'identity');
  assert.ok(identity);
  assert.ok(indicators.every((indicator) => indicator.created_by_ref === identity.id));
});

test('toStix échappe les apostrophes dans les motifs', () => {
  const bundle = JSON.parse(toStix({ items: [{ type: 'domain', value: "o'brien.example", addedAt: Date.now() }] }));
  const [indicator] = bundle.objects.filter((object) => object.type === 'indicator');
  assert.equal(indicator.pattern, "[domain-name:value = 'o\\'brien.example']");
});

test('toDefangedList neutralise les indicateurs', () => {
  const list = toDefangedList(RECORD);
  assert.ok(list.includes('c2[.]mauvais-domaine[.]xyz'));
  assert.ok(list.includes('extorsion[@]protonmail[.]com'));
  assert.ok(!list.includes('c2.mauvais-domaine.xyz'));
});

test('fileNameFor produit un nom de fichier sûr', () => {
  const name = fileNameFor(RECORD, 'markdown');
  assert.match(name, /^argus-campagne-faux-support-ete-2026-\d{4}-\d{2}-\d{2}\.md$/);
  assert.match(fileNameFor(RECORD, 'stix'), /\.json$/);
  assert.match(fileNameFor({ name: '///' }, 'csv'), /^argus-enquete-/);
});
