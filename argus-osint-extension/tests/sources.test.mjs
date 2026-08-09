import test from 'node:test';
import assert from 'node:assert/strict';

import { SOURCES, CATEGORIES, sourcesFor, groupByCategory, buildUrl, compileCustomSource } from '../src/lib/sources.js';
import { ENTITY_TYPES } from '../src/lib/detectors.js';

/** Valeur d'exemple pour chaque type déclarable par une source. */
const SAMPLES = {
  ipv4: '8.8.8.8',
  ipv6: '2001:4860:4860::8888',
  cidr: '185.199.108.0/22',
  domain: 'exemple.fr',
  url: 'https://exemple.fr/page?a=1&b=2',
  email: 'contact@exemple.fr',
  username: 'john_doe',
  phone: '+33123456789',
  md5: 'd41d8cd98f00b204e9800998ecf8427e',
  sha1: 'da39a3ee5e6b4b0d3255bfef95601890afd80709',
  sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  sha512: 'a'.repeat(128),
  btc: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
  eth: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
  xmr: '4'.repeat(95),
  iban: 'FR7630006000011234567890189',
  cve: 'CVE-2021-44228',
  asn: 'AS15169',
  mac: '00:1a:2b:3c:4d:5e',
  onion: 'exemple.onion',
  coords: '48.8583,2.2944',
  text: 'Jean Dupont Paris',
};

test('les identifiants de source sont uniques', () => {
  const ids = SOURCES.map((source) => source.id);
  assert.equal(new Set(ids).size, ids.length, `doublon parmi : ${ids.filter((id, index) => ids.indexOf(id) !== index)}`);
});

test('chaque source déclare une catégorie et des types connus', () => {
  for (const source of SOURCES) {
    assert.ok(CATEGORIES[source.category], `catégorie inconnue pour ${source.id} : ${source.category}`);
    assert.ok(source.types.length > 0, `${source.id} ne déclare aucun type`);
    for (const type of source.types) {
      assert.ok(ENTITY_TYPES[type], `type inconnu « ${type} » déclaré par ${source.id}`);
      assert.ok(SAMPLES[type], `pas d'échantillon de test pour le type ${type}`);
    }
  }
});

test('chaque source construit une URL https valide pour tous ses types', () => {
  for (const source of SOURCES) {
    for (const type of source.types) {
      const url = buildUrl(source, SAMPLES[type], type);
      assert.ok(url, `${source.id} n'a produit aucune URL pour ${type}`);
      let parsed;
      assert.doesNotThrow(() => {
        parsed = new URL(url);
      }, `${source.id} produit une URL invalide pour ${type} : ${url}`);
      assert.equal(parsed.protocol, 'https:', `${source.id} n'utilise pas HTTPS pour ${type} : ${url}`);
      assert.ok(!/\{q\}|\{raw\}|undefined|NaN/.test(url), `gabarit non substitué dans ${source.id} : ${url}`);
    }
  }
});

test('les valeurs sont encodées et ne peuvent pas casser l\'URL', () => {
  const hostile = 'exemple.fr/../../evil?x=1#frag &z';
  for (const source of SOURCES.filter((item) => item.types.includes('domain'))) {
    const url = buildUrl(source, hostile, 'domain');
    const parsed = new URL(url);
    assert.ok(
      parsed.hostname.endsWith(new URL(source.build('exemple.fr', 'domain')).hostname),
      `${source.id} : l'hôte a changé sous une valeur hostile (${parsed.hostname})`,
    );
  }
});

test('sourcesFor filtre par type et respecte les désactivations', () => {
  const forIp = sourcesFor('ipv4');
  assert.ok(forIp.length > 5);
  assert.ok(forIp.every((source) => source.types.includes('ipv4')));

  const withoutShodan = sourcesFor('ipv4', { disabled: ['shodan-host'] });
  assert.ok(!withoutShodan.some((source) => source.id === 'shodan-host'));
});

test('sourcesFor intègre les sources personnalisées valides', () => {
  const custom = [{ id: 'cti-maison', name: 'CTI maison', types: ['ipv4'], template: 'https://cti.interne/r?q={q}' }];
  const list = sourcesFor('ipv4', { custom });
  const found = list.find((source) => source.id === 'cti-maison');
  assert.ok(found, 'la source personnalisée devrait apparaître');
  assert.equal(buildUrl(found, '8.8.8.8', 'ipv4'), 'https://cti.interne/r?q=8.8.8.8');
});

test('compileCustomSource rejette les gabarits non http(s)', () => {
  assert.equal(compileCustomSource({ id: 'x', template: 'javascript:alert(1)' }), null);
  assert.equal(compileCustomSource({ id: 'x', template: 'file:///etc/passwd' }), null);
  assert.equal(compileCustomSource({ template: 'https://ok/{q}' }), null, 'un identifiant est obligatoire');
  assert.ok(compileCustomSource({ id: 'x', template: 'https://ok/{q}' }));
});

test('groupByCategory ordonne les groupes', () => {
  const groups = groupByCategory(sourcesFor('domain'));
  const orders = groups.map((group) => CATEGORIES[group.category].order);
  assert.deepEqual(orders, [...orders].sort((a, b) => a - b));
  assert.ok(groups.every((group) => group.items.length > 0));
});

test('chaque type d\'entité exploitable dispose d\'au moins une source', () => {
  const pivotable = Object.keys(ENTITY_TYPES).filter((type) => type !== 'cidr');
  for (const type of pivotable) {
    assert.ok(sourcesFor(type).length > 0, `aucune source pour le type ${type}`);
  }
});
