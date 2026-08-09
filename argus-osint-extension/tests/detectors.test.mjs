import test from 'node:test';
import assert from 'node:assert/strict';

import { detectType, extractEntities, normalize, summarize } from '../src/lib/detectors.js';
import {
  refang,
  defang,
  isPlausibleDomain,
  isValidBech32,
  isValidBitcoinAddress,
  isValidIban,
  isValidCoordinates,
  isPrivateIpv4,
} from '../src/lib/patterns.js';

test('detectType reconnaît les types principaux', () => {
  const cases = [
    ['8.8.8.8', 'ipv4'],
    ['2001:4860:4860::8888', 'ipv6'],
    ['192.168.1.0/24', 'cidr'],
    ['https://exemple.fr/chemin?a=1', 'url'],
    ['contact@exemple.fr', 'email'],
    ['exemple.fr', 'domain'],
    ['d41d8cd98f00b204e9800998ecf8427e', 'md5'],
    ['da39a3ee5e6b4b0d3255bfef95601890afd80709', 'sha1'],
    ['e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'sha256'],
    ['CVE-2021-44228', 'cve'],
    ['AS15169', 'asn'],
    ['00:1A:2B:3C:4D:5E', 'mac'],
    ['0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 'eth'],
    ['1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', 'btc'],
    ['bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', 'btc'],
    ['48.858370,2.294481', 'coords'],
    ['FR7630006000011234567890189', 'iban'],
    ['+33 1 23 45 67 89', 'phone'],
    ['duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion', 'onion'],
  ];
  for (const [value, expected] of cases) {
    assert.equal(detectType(value).type, expected, `${value} devrait être de type ${expected}`);
  }
});

test('detectType retombe sur le pseudonyme puis le texte libre', () => {
  assert.equal(detectType('@john_doe').type, 'username');
  assert.equal(detectType('john_doe42').type, 'username');
  assert.equal(detectType('Jean Dupont, Paris').type, 'text');
});

test('detectType neutralise les indicateurs défangés', () => {
  assert.deepEqual(
    { type: detectType('hxxps://malveillant[.]com/payload').type, value: detectType('hxxps://malveillant[.]com/payload').normalized },
    { type: 'url', value: 'https://malveillant.com/payload' },
  );
  assert.equal(detectType('mechant[.]exemple[.]fr').type, 'domain');
  assert.equal(detectType('victime[at]exemple[.]fr').type, 'email');
});

test('detectType signale les IP privées', () => {
  assert.equal(detectType('10.0.0.5').private, true);
  assert.equal(detectType('8.8.8.8').private, undefined);
});

test('normalize met en forme les valeurs', () => {
  assert.equal(normalize('domain', 'ExEmple.FR.'), 'exemple.fr');
  assert.equal(normalize('sha256', 'ABCDEF'), 'abcdef');
  assert.equal(normalize('cve', 'cve-2021-44228'), 'CVE-2021-44228');
  assert.equal(normalize('mac', '00-1A-2B-3C-4D-5E'), '00:1a:2b:3c:4d:5e');
  assert.equal(normalize('username', '@Bob'), 'Bob');
  assert.equal(normalize('phone', '+33 (0)1 23.45.67'), '+3301234567');
  assert.equal(normalize('url', 'https://exemple.fr/page.'), 'https://exemple.fr/page');
});

test('refang et defang sont réversibles sur les cas courants', () => {
  assert.equal(refang('hxxp://mauvais[.]site[.]fr/a'), 'http://mauvais.site.fr/a');
  assert.equal(refang('admin[at]cible(.)com'), 'admin@cible.com');
  assert.equal(defang('https://cible.com'), 'hxxps://cible[.]com');
  assert.equal(refang(defang('https://cible.com')), 'https://cible.com');
});

test('isPlausibleDomain écarte les noms de fichiers', () => {
  assert.equal(isPlausibleDomain('exemple.fr'), true);
  assert.equal(isPlausibleDomain('exemple.com'), true, '.com est un TLD, pas une extension');
  assert.equal(isPlausibleDomain('sous.domaine.exemple.co.uk'), true);
  assert.equal(isPlausibleDomain('rapport.pdf'), false);
  assert.equal(isPlausibleDomain('script.js'), false);
  assert.equal(isPlausibleDomain('archive.zip'), false);
  // Arbitrage documenté : ces suffixes sont lus comme des fichiers, pas des TLD.
  assert.equal(isPlausibleDomain('README.md'), false);
  assert.equal(isPlausibleDomain('deploy.sh'), false);
});

test('validation bech32 et bitcoin', () => {
  assert.equal(isValidBech32('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'), true);
  assert.equal(isValidBech32('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5'), false);
  assert.equal(isValidBitcoinAddress('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'), true);
  assert.equal(isValidBitcoinAddress('bc1qinvalidchecksum0000000000000000000'), false);
});

test('validation IBAN par mod-97', () => {
  assert.equal(isValidIban('FR7630006000011234567890189'), true);
  assert.equal(isValidIban('GB82 WEST 1234 5698 7654 32'), true);
  assert.equal(isValidIban('FR7630006000011234567890188'), false);
});

test('validation des coordonnées et des plages privées', () => {
  assert.equal(isValidCoordinates('48.8583,2.2944'), true);
  assert.equal(isValidCoordinates('91.0,2.0'), false);
  assert.equal(isPrivateIpv4('172.16.4.2'), true);
  assert.equal(isPrivateIpv4('172.32.4.2'), false);
  assert.equal(isPrivateIpv4('100.64.1.1'), true);
});

const RAPPORT = `
Rapport d'incident — 2026-08-09

Le poste a contacté hxxps://c2[.]mauvais-domaine[.]xyz/beacon puis 185.199.108.153.
Second serveur : 45.33.32.156 (AS63949). Trafic interne depuis 192.168.1.42.
Charge utile : e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
Ancien échantillon : d41d8cd98f00b204e9800998ecf8427e
Contact du maître chanteur : extorsion@protonmail.com — rançon vers 1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa
Exploite CVE-2021-44228. Pièce jointe : facture.pdf, script.js
Voir aussi https://blog.exemple.fr/analyse et http://185.199.108.153/x
`;

test('extractEntities dédoublonne, filtre et déduit', () => {
  const entities = extractEntities(RAPPORT);
  const values = new Set(entities.map((entity) => `${entity.type}:${entity.value}`));

  assert.ok(values.has('url:https://c2.mauvais-domaine.xyz/beacon'), 'URL défangée refanguée');
  assert.ok(values.has('domain:c2.mauvais-domaine.xyz'), 'domaine déduit de l\'URL');
  assert.ok(values.has('ipv4:185.199.108.153'));
  assert.ok(values.has('ipv4:45.33.32.156'));
  assert.ok(!values.has('ipv4:192.168.1.42'), 'IP privée écartée par défaut');
  assert.ok(values.has('sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'));
  assert.ok(values.has('md5:d41d8cd98f00b204e9800998ecf8427e'));
  assert.ok(values.has('email:extorsion@protonmail.com'));
  assert.ok(values.has('domain:protonmail.com'), 'domaine déduit de l\'e-mail');
  assert.ok(values.has('btc:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'));
  assert.ok(values.has('cve:CVE-2021-44228'));
  assert.ok(!values.has('domain:facture.pdf'), 'nom de fichier écarté');
  assert.ok(!values.has('domain:script.js'), 'nom de fichier écarté');

  const md5InsideSha = entities.filter(
    (entity) => entity.type === 'md5' && 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'.includes(entity.value),
  );
  assert.equal(md5InsideSha.length, 0, 'aucun MD5 découpé dans un SHA-256');
});

test('extractEntities honore les options', () => {
  const withPrivate = extractEntities(RAPPORT, { includePrivateIps: true });
  assert.ok(withPrivate.some((entity) => entity.value === '192.168.1.42'));

  const withoutDerived = extractEntities(RAPPORT, { deriveFromUrls: false });
  assert.ok(!withoutDerived.some((entity) => entity.type === 'domain' && entity.value === 'protonmail.com'));

  const noisy = extractEntities('Appelez le +33 1 23 45 67 89 ou allez en 48.8583,2.2944', { includeNoisy: true });
  assert.ok(noisy.some((entity) => entity.type === 'phone'));
  assert.ok(noisy.some((entity) => entity.type === 'coords'));

  const quiet = extractEntities('Appelez le +33 1 23 45 67 89', {});
  assert.equal(quiet.filter((entity) => entity.type === 'phone').length, 0);
});

test('extractEntities compte les occurrences', () => {
  const entities = extractEntities('a.exemple.fr et a.exemple.fr et b.exemple.fr');
  const first = entities.find((entity) => entity.value === 'a.exemple.fr');
  assert.equal(first.count, 2);
  assert.equal(summarize(entities).domain, 2);
});

test('extractEntities respecte la limite et tolère les entrées vides', () => {
  assert.deepEqual(extractEntities(''), []);
  assert.deepEqual(extractEntities(null), []);
  const many = Array.from({ length: 50 }, (_, index) => `h${index}.exemple.fr`).join(' ');
  assert.equal(extractEntities(many, { limit: 10 }).length, 10);
});
