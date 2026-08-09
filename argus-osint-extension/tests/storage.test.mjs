import test from 'node:test';
import assert from 'node:assert/strict';

// Aucune API `chrome` en environnement Node : storage.js bascule sur son
// repli mémoire, ce qui permet de tester toute la logique métier.
import {
  DEFAULT_SETTINGS,
  getSettings,
  saveSettings,
  createCase,
  listCases,
  getCase,
  updateCase,
  deleteCase,
  setActiveCase,
  ensureActiveCase,
  addToCase,
  removeFromCase,
  updateCaseItem,
  addHistory,
  getHistory,
  clearHistory,
  exportAll,
  importAll,
  purgeAll,
} from '../src/lib/storage.js';

test.beforeEach(async () => {
  await purgeAll();
});

test('les réglages par défaut sont complétés puis fusionnés', async () => {
  const settings = await getSettings();
  assert.deepEqual(settings, DEFAULT_SETTINGS);

  await saveSettings({ maxBulkOpen: 12 });
  const updated = await getSettings();
  assert.equal(updated.maxBulkOpen, 12);
  assert.equal(updated.theme, DEFAULT_SETTINGS.theme, 'les autres clés restent intactes');
});

test('cycle de vie d\'un dossier', async () => {
  const created = await createCase('Enquête A');
  assert.equal(created.name, 'Enquête A');
  assert.deepEqual(created.items, []);

  await createCase('Enquête B');
  assert.equal((await listCases()).length, 2);

  await updateCase(created.id, { notes: 'note' });
  assert.equal((await getCase(created.id)).notes, 'note');

  await deleteCase(created.id);
  assert.equal(await getCase(created.id), null);
  assert.equal((await listCases()).length, 1);
});

test('createCase nomme le dossier par défaut quand le nom est vide', async () => {
  const created = await createCase('   ');
  assert.match(created.name, /^Enquête du /);
});

test('ensureActiveCase crée puis réutilise le dossier courant', async () => {
  const first = await ensureActiveCase();
  const second = await ensureActiveCase();
  assert.equal(first.id, second.id);
  assert.equal((await listCases()).length, 1);
});

test('supprimer le dossier actif bascule sur un autre', async () => {
  const a = await createCase('A');
  await createCase('B');
  await setActiveCase(a.id);
  await deleteCase(a.id);
  const active = await ensureActiveCase();
  assert.equal(active.name, 'B');
});

test('addToCase dédoublonne sur (type, valeur)', async () => {
  await createCase('Dossier');
  const first = await addToCase([
    { type: 'ipv4', value: '8.8.8.8' },
    { type: 'domain', value: 'exemple.fr' },
  ]);
  assert.deepEqual({ added: first.added, skipped: first.skipped }, { added: 2, skipped: 0 });

  const second = await addToCase([
    { type: 'ipv4', value: '8.8.8.8' },
    { type: 'ipv4', value: '1.1.1.1' },
  ]);
  assert.deepEqual({ added: second.added, skipped: second.skipped }, { added: 1, skipped: 1 });
  assert.equal(second.case.items.length, 3);
});

test('annotation et retrait d\'un indicateur', async () => {
  const record = await createCase('Dossier');
  const { case: withItems } = await addToCase([{ type: 'ipv4', value: '8.8.8.8' }]);
  const [item] = withItems.items;

  await updateCaseItem(item.id, { note: 'résolveur public' }, record.id);
  assert.equal((await getCase(record.id)).items[0].note, 'résolveur public');

  await removeFromCase(item.id, record.id);
  assert.equal((await getCase(record.id)).items.length, 0);
});

test('historique : dédoublonnage, ordre et limite', async () => {
  await saveSettings({ historyLimit: 3 });
  await addHistory({ value: 'a.fr', type: 'domain' });
  await addHistory({ value: 'b.fr', type: 'domain' });
  await addHistory({ value: 'a.fr', type: 'domain' });
  let history = await getHistory();
  assert.deepEqual(history.map((entry) => entry.value), ['a.fr', 'b.fr']);

  await addHistory({ value: 'c.fr', type: 'domain' });
  await addHistory({ value: 'd.fr', type: 'domain' });
  history = await getHistory();
  assert.equal(history.length, 3);
  assert.equal(history[0].value, 'd.fr');

  await clearHistory();
  assert.deepEqual(await getHistory(), []);
});

test('historique désactivé : rien n\'est enregistré', async () => {
  await saveSettings({ historyEnabled: false });
  await addHistory({ value: 'a.fr', type: 'domain' });
  assert.deepEqual(await getHistory(), []);
});

test('sauvegarde et restauration', async () => {
  await createCase('À sauvegarder');
  await addToCase([{ type: 'domain', value: 'exemple.fr' }]);
  const backup = await exportAll();
  assert.equal(backup.format, 'argus-backup');

  await purgeAll();
  assert.equal((await listCases()).length, 0);

  await importAll(backup);
  const restored = await listCases();
  assert.equal(restored.length, 1);
  assert.equal(restored[0].items[0].value, 'exemple.fr');

  await assert.rejects(() => importAll({ format: 'autre' }), /Format de sauvegarde inconnu/);
});
