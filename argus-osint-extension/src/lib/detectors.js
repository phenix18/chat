/**
 * Détection du type d'une valeur et extraction en masse d'entités OSINT.
 *
 * Module pur : aucune dépendance à l'API `chrome`, testable sous Node.
 */
import {
  reFull,
  reScan,
  refang,
  isPlausibleDomain,
  isValidBitcoinAddress,
  isValidIban,
  isValidCoordinates,
  isPrivateIpv4,
} from './patterns.js';

/** Types d'entités reconnus, avec leur libellé et leur icône. */
export const ENTITY_TYPES = {
  url: { label: 'URL', icon: '🔗' },
  domain: { label: 'Domaine', icon: '🌐' },
  ipv4: { label: 'IPv4', icon: '📍' },
  ipv6: { label: 'IPv6', icon: '📍' },
  cidr: { label: 'Plage CIDR', icon: '🗺️' },
  email: { label: 'E-mail', icon: '✉️' },
  username: { label: 'Pseudonyme', icon: '👤' },
  phone: { label: 'Téléphone', icon: '📞' },
  md5: { label: 'Hash MD5', icon: '🧬' },
  sha1: { label: 'Hash SHA-1', icon: '🧬' },
  sha256: { label: 'Hash SHA-256', icon: '🧬' },
  sha512: { label: 'Hash SHA-512', icon: '🧬' },
  btc: { label: 'Adresse Bitcoin', icon: '₿' },
  eth: { label: 'Adresse Ethereum', icon: 'Ξ' },
  xmr: { label: 'Adresse Monero', icon: 'ɱ' },
  iban: { label: 'IBAN', icon: '🏦' },
  cve: { label: 'CVE', icon: '🛡️' },
  asn: { label: 'ASN', icon: '🛰️' },
  mac: { label: 'Adresse MAC', icon: '🔌' },
  onion: { label: 'Service .onion', icon: '🧅' },
  coords: { label: 'Coordonnées', icon: '🧭' },
  text: { label: 'Texte libre', icon: '🔍' },
};

/**
 * Ordre de test pour une valeur unique : du plus spécifique au plus générique.
 * Chaque entrée valide entièrement la chaîne (ancrage `^…$`).
 */
const SINGLE_VALUE_TESTS = [
  ['url', (v) => reFull('url').test(v)],
  ['email', (v) => reFull('email').test(v)],
  ['cidr', (v) => reFull('cidr').test(v)],
  ['ipv4', (v) => reFull('ipv4').test(v)],
  ['ipv6', (v) => reFull('ipv6').test(v)],
  ['onion', (v) => reFull('onion', 'i').test(v)],
  ['cve', (v) => reFull('cve', 'i').test(v)],
  ['asn', (v) => reFull('asn', 'i').test(v)],
  ['mac', (v) => reFull('mac').test(v)],
  ['eth', (v) => reFull('eth').test(v)],
  ['sha512', (v) => reFull('sha512').test(v)],
  ['sha256', (v) => reFull('sha256').test(v)],
  ['sha1', (v) => reFull('sha1').test(v)],
  ['md5', (v) => reFull('md5').test(v)],
  ['xmr', (v) => reFull('xmr').test(v)],
  ['btc', (v) => reFull('btc').test(v) && isValidBitcoinAddress(v)],
  ['iban', (v) => isValidIban(v)],
  ['coords', (v) => isValidCoordinates(v)],
  ['domain', (v) => isPlausibleDomain(v)],
  ['phone', (v) => reFull('phone').test(v)],
  ['username', (v) => /^@[A-Za-z0-9_.]{2,30}$/.test(v) || /^[A-Za-z0-9][A-Za-z0-9_.\-]{1,38}$/.test(v)],
];

/**
 * Détermine le type d'une valeur isolée.
 * @param {string} raw valeur brute (éventuellement neutralisée : hxxp, [.])
 * @returns {{type: string, value: string, normalized: string, private?: boolean}}
 */
export function detectType(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { type: 'text', value: '', normalized: '' };

  const candidate = refang(trimmed).trim();

  for (const [type, test] of SINGLE_VALUE_TESTS) {
    if (!test(candidate)) continue;
    const result = { type, value: trimmed, normalized: normalize(type, candidate) };
    if (type === 'ipv4' && isPrivateIpv4(candidate)) result.private = true;
    return result;
  }

  return { type: 'text', value: trimmed, normalized: candidate };
}

/** Normalise une valeur selon son type (casse, préfixes, espaces). */
export function normalize(type, value) {
  const v = String(value).trim();
  switch (type) {
    case 'domain':
    case 'email':
    case 'onion':
      return v.toLowerCase().replace(/\.$/, '');
    case 'md5':
    case 'sha1':
    case 'sha256':
    case 'sha512':
      return v.toLowerCase();
    case 'cve':
    case 'asn':
      return v.toUpperCase();
    case 'mac':
      return v.toLowerCase().replace(/-/g, ':');
    case 'iban':
      return v.replace(/\s+/g, '').toUpperCase();
    case 'phone':
      return v.replace(/[^\d+]/g, '');
    case 'coords':
      return v.replace(/\s+/g, '');
    case 'username':
      return v.replace(/^@/, '');
    case 'url':
      return v.replace(/[.,;:!?)]+$/, '');
    default:
      return v;
  }
}

/**
 * Ordre de balayage pour l'extraction en masse. Les motifs les plus longs et
 * les plus spécifiques passent en premier : les plages déjà consommées sont
 * masquées, ce qui évite qu'un SHA-256 soit redécoupé en MD5, ou qu'un domaine
 * soit ré-extrait depuis une URL.
 */
const SCAN_ORDER = [
  ['url', null],
  ['email', null],
  ['onion', null],
  ['cidr', null],
  ['ipv4', null],
  ['ipv6', null],
  ['eth', null],
  ['sha512', null],
  ['sha256', null],
  ['sha1', null],
  ['md5', null],
  ['xmr', null],
  ['btc', isValidBitcoinAddress],
  ['cve', null],
  ['asn', null],
  ['mac', null],
  ['iban', isValidIban],
  ['coords', isValidCoordinates],
  ['domain', isPlausibleDomain],
  ['phone', null],
];

/** Types nécessitant une activation explicite (trop bruyants par défaut). */
export const NOISY_TYPES = new Set(['phone', 'iban', 'coords', 'asn', 'mac']);

/**
 * Extrait toutes les entités d'un bloc de texte.
 *
 * @param {string} text texte source (page, presse-papiers, coller en masse…)
 * @param {object} [options]
 * @param {boolean} [options.includeNoisy=false] inclure téléphones, IBAN, coordonnées…
 * @param {boolean} [options.includePrivateIps=false] conserver les IP privées / réservées
 * @param {boolean} [options.deriveFromUrls=true] extraire le domaine des URL et des e-mails
 * @param {number}  [options.limit=2000] nombre maximum d'entités retournées
 * @returns {Array<{type:string,value:string,count:number,derived?:boolean}>}
 */
export function extractEntities(text, options = {}) {
  const {
    includeNoisy = false,
    includePrivateIps = false,
    deriveFromUrls = true,
    limit = 2000,
  } = options;

  const source = refang(String(text ?? ''));
  if (!source) return [];

  const consumed = []; // plages [start, end) déjà attribuées
  const overlaps = (start, end) => consumed.some(([s, e]) => start < e && end > s);
  /** @type {Map<string, {type:string,value:string,count:number,derived?:boolean}>} */
  const found = new Map();

  const add = (type, value, derived = false) => {
    const normalized = normalize(type, value);
    if (!normalized) return;
    const key = `${type}:${normalized}`;
    const existing = found.get(key);
    if (existing) {
      existing.count += 1;
      if (!derived) existing.derived = false;
      return;
    }
    found.set(key, { type, value: normalized, count: 1, ...(derived ? { derived: true } : {}) });
  };

  for (const [type, validate] of SCAN_ORDER) {
    if (!includeNoisy && NOISY_TYPES.has(type)) continue;
    const pattern = reScan(type);
    let match;
    while ((match = pattern.exec(source)) !== null) {
      const value = match[0];
      const start = match.index;
      const end = start + value.length;
      if (match[0].length === 0) {
        pattern.lastIndex += 1;
        continue;
      }
      if (overlaps(start, end)) continue;
      const cleaned = type === 'url' ? normalize('url', value) : value;
      if (validate && !validate(cleaned)) continue;
      if (type === 'ipv4' && !includePrivateIps && isPrivateIpv4(cleaned)) {
        consumed.push([start, end]);
        continue;
      }
      consumed.push([start, end]);
      add(type, cleaned);
    }
  }

  if (deriveFromUrls) {
    for (const entity of [...found.values()]) {
      if (entity.type === 'url') {
        const host = hostFromUrl(entity.value);
        if (host && isPlausibleDomain(host)) add('domain', host, true);
        else if (host && reFull('ipv4').test(host)) {
          if (includePrivateIps || !isPrivateIpv4(host)) add('ipv4', host, true);
        }
      } else if (entity.type === 'email') {
        const host = entity.value.split('@')[1];
        if (host && isPlausibleDomain(host)) add('domain', host, true);
      }
    }
  }

  return [...found.values()]
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type) || a.value.localeCompare(b.value))
    .slice(0, limit);
}

/** Extrait l'hôte d'une URL sans dépendre d'un DOM. */
export function hostFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^\[|\]$/g, '');
  } catch {
    const match = /^https?:\/\/(?:[^@/]*@)?([^/:?#]+)/i.exec(String(url));
    return match ? match[1] : '';
  }
}

/** Compte les entités par type : `{ domain: 12, ipv4: 3 }`. */
export function summarize(entities) {
  return entities.reduce((acc, entity) => {
    acc[entity.type] = (acc[entity.type] || 0) + 1;
    return acc;
  }, {});
}

/** Libellé lisible d'un type. */
export function labelFor(type) {
  return ENTITY_TYPES[type]?.label ?? type;
}

/** Icône associée à un type. */
export function iconFor(type) {
  return ENTITY_TYPES[type]?.icon ?? '•';
}
