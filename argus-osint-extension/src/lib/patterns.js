/**
 * Expressions régulières et validateurs des entités OSINT (IOC).
 *
 * Module pur : aucune dépendance à l'API `chrome`, testable sous Node.
 * Toutes les regex globales sont recréées à la demande (`re()`) pour éviter
 * les effets de bord du `lastIndex` partagé.
 */

/**
 * Extensions de fichiers courantes : évite de prendre `rapport.pdf` pour un domaine.
 *
 * Arbitrage assumé — certaines entrées sont aussi de vrais TLD (`.md` Moldavie,
 * `.pl` Pologne, `.py` Paraguay, `.rs` Serbie, `.sh` Sainte-Hélène, `.zip`, `.mov`).
 * Dans les corpus qu'analyse Argus (pages web, journaux, rapports), la lecture
 * « nom de fichier » est très majoritaire : ces suffixes restent donc filtrés.
 * `.com` en revanche est retiré de la liste : le TLD y est incomparablement plus
 * fréquent que l'exécutable MS-DOS.
 */
export const FILE_EXTENSIONS = new Set([
  '7z', 'apk', 'asp', 'aspx', 'avi', 'bat', 'bin', 'bmp', 'c', 'cfg', 'cgi', 'conf',
  'cpp', 'css', 'csv', 'dat', 'dll', 'doc', 'docx', 'dmg', 'eml', 'exe', 'flv', 'gif', 'go',
  'gz', 'htm', 'html', 'ico', 'img', 'ini', 'iso', 'jar', 'java', 'jpeg', 'jpg', 'js', 'json',
  'jsx', 'log', 'lnk', 'md', 'mkv', 'mov', 'mp3', 'mp4', 'msi', 'odt', 'ogg', 'pcap', 'pdf',
  'php', 'pl', 'png', 'ppt', 'pptx', 'ps1', 'py', 'rar', 'rb', 'rs', 'rtf', 'sh', 'sql', 'svg',
  'swf', 'sys', 'tar', 'tgz', 'tif', 'tiff', 'ts', 'tsx', 'txt', 'vbs', 'wav', 'webm', 'webp',
  'wmv', 'xls', 'xlsx', 'xml', 'yaml', 'yml', 'zip',
]);

const IPV4_OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d{2}|[1-9]?\\d)';
const IPV4 = `(?:${IPV4_OCTET}\\.){3}${IPV4_OCTET}`;
const IPV6_GROUP = '[0-9A-Fa-f]{1,4}';
const IPV6 = [
  `(?:${IPV6_GROUP}:){7}${IPV6_GROUP}`,
  `(?:${IPV6_GROUP}:){1,7}:`,
  `(?:${IPV6_GROUP}:){1,6}:${IPV6_GROUP}`,
  `(?:${IPV6_GROUP}:){1,5}(?::${IPV6_GROUP}){1,2}`,
  `(?:${IPV6_GROUP}:){1,4}(?::${IPV6_GROUP}){1,3}`,
  `(?:${IPV6_GROUP}:){1,3}(?::${IPV6_GROUP}){1,4}`,
  `(?:${IPV6_GROUP}:){1,2}(?::${IPV6_GROUP}){1,5}`,
  `${IPV6_GROUP}:(?::${IPV6_GROUP}){1,6}`,
  `:(?:(?::${IPV6_GROUP}){1,7}|:)`,
  `fe80:(?::${IPV6_GROUP}){0,4}%[0-9a-zA-Z]+`,
].join('|');

/**
 * Sources des motifs, sous forme de chaînes (sans drapeaux) pour pouvoir les
 * composer et les instancier avec les drapeaux voulus.
 */
export const PATTERN_SOURCES = {
  url: 'https?:\\/\\/[^\\s"\'<>()\\[\\]{}\\\\`]+',
  email: "[A-Za-z0-9._%+\\-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,24}",
  ipv4: IPV4,
  cidr: `${IPV4}\\/(?:3[0-2]|[12]?\\d)`,
  ipv6: IPV6,
  domain: '(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,24}',
  onion: '[a-z2-7]{16}(?:[a-z2-7]{40})?\\.onion',
  md5: '[A-Fa-f0-9]{32}',
  sha1: '[A-Fa-f0-9]{40}',
  sha256: '[A-Fa-f0-9]{64}',
  sha512: '[A-Fa-f0-9]{128}',
  btc: '(?:[13][a-km-zA-HJ-NP-Z1-9]{25,34}|bc1[023456789acdefghjklmnpqrstuvwxyz]{11,71})',
  eth: '0x[a-fA-F0-9]{40}',
  xmr: '4[0-9AB][1-9A-HJ-NP-Za-km-z]{93}',
  cve: 'CVE-\\d{4}-\\d{4,7}',
  asn: 'AS\\d{1,10}',
  mac: '(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}',
  coords: '[-+]?\\d{1,2}\\.\\d{3,12}\\s*,\\s*[-+]?\\d{1,3}\\.\\d{3,12}',
  iban: '[A-Z]{2}\\d{2}[A-Z0-9]{11,30}',
  phone: '\\+\\d[\\d\\s.\\-()]{7,20}\\d',
  handle: '@[A-Za-z0-9_.]{2,30}',
  username: '[A-Za-z0-9][A-Za-z0-9_.\\-]{1,38}',
};

/** Fabrique une regex à partir d'un motif nommé. */
export function re(name, flags = '') {
  return new RegExp(PATTERN_SOURCES[name], flags);
}

/** Regex ancrée : la valeur entière doit correspondre. */
export function reFull(name, flags = '') {
  return new RegExp(`^(?:${PATTERN_SOURCES[name]})$`, flags);
}

/** Regex de balayage : correspondance sur des frontières de mots « élargies ». */
export function reScan(name) {
  return new RegExp(`(?<![\\w.\\-@/])(?:${PATTERN_SOURCES[name]})(?![\\w\\-])`, 'g');
}

/* ------------------------------------------------------------- refanging --- */

const DEFANG_RULES = [
  [/\bhxxp(s?):/gi, 'http$1:'],
  [/\bh\[?tt\]?p(s?)\[?:\]?/gi, 'http$1:'],
  [/\bmeow(s?):\/\//gi, 'http$1://'],
  [/\[\s*\.\s*\]|\(\s*\.\s*\)|\{\s*\.\s*\}|\\\./g, '.'],
  [/\[\s*(?:dot|point|punto)\s*\]|\(\s*(?:dot|point)\s*\)/gi, '.'],
  [/\s+(?:dot|point)\s+/gi, '.'],
  [/\[\s*:\s*\]/g, ':'],
  [/\[\s*(?:@|at)\s*\]|\(\s*(?:@|at)\s*\)/gi, '@'],
  [/\s+(?:at|arobase)\s+/gi, '@'],
  [/\[\s*\/\s*\]/g, '/'],
  [/\[\s*(?:slash)\s*\]/gi, '/'],
];

/** Rend « inoffensif » un IOC neutralisé (hxxp://exemple[.]com → http://exemple.com). */
export function refang(text) {
  if (typeof text !== 'string') return '';
  return DEFANG_RULES.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), text);
}

/** Neutralise un IOC pour un partage sans risque de clic (http → hxxp, . → [.]). */
export function defang(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\bhttp(s?):/gi, 'hxxp$1:')
    .replace(/\./g, '[.]')
    .replace(/@/g, '[@]');
}

/* ------------------------------------------------------------ validateurs --- */

/** Vérifie qu'un libellé ressemble à un domaine plausible (et non à un fichier). */
export function isPlausibleDomain(value) {
  if (!value || value.length > 253) return false;
  if (!reFull('domain').test(value)) return false;
  const labels = value.toLowerCase().split('.');
  const tld = labels[labels.length - 1];
  if (FILE_EXTENSIONS.has(tld)) return false;
  if (/^\d+$/.test(tld)) return false;
  return labels.every((label) => label.length >= 1 && label.length <= 63);
}

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32_GENERATOR = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function bech32Polymod(values) {
  let chk = 1;
  for (const value of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ value;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= BECH32_GENERATOR[i];
  }
  return chk >>> 0;
}

function bech32HrpExpand(hrp) {
  const out = [];
  for (const ch of hrp) out.push(ch.charCodeAt(0) >>> 5);
  out.push(0);
  for (const ch of hrp) out.push(ch.charCodeAt(0) & 31);
  return out;
}

/** Validation complète de la somme de contrôle bech32 / bech32m (SegWit). */
export function isValidBech32(address) {
  const value = String(address).toLowerCase();
  const sep = value.lastIndexOf('1');
  if (sep < 1 || sep + 7 > value.length || value.length > 90) return false;
  const hrp = value.slice(0, sep);
  const data = [];
  for (const ch of value.slice(sep + 1)) {
    const index = BECH32_CHARSET.indexOf(ch);
    if (index === -1) return false;
    data.push(index);
  }
  const checksum = bech32Polymod([...bech32HrpExpand(hrp), ...data]);
  return checksum === 1 || checksum === 0x2bc830a3; // bech32 | bech32m
}

/** Adresse Bitcoin : legacy (charset base58) ou bech32 avec somme de contrôle. */
export function isValidBitcoinAddress(value) {
  if (/^bc1/i.test(value)) return isValidBech32(value);
  return /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(value);
}

/** IBAN : structure + contrôle mod-97 (ISO 13616). */
export function isValidIban(value) {
  const iban = String(value).replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const chunk = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const digit of chunk) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/** Coordonnées géographiques dans les bornes valides. */
export function isValidCoordinates(value) {
  const match = /^([-+]?\d{1,2}(?:\.\d+)?)\s*,\s*([-+]?\d{1,3}(?:\.\d+)?)$/.exec(String(value).trim());
  if (!match) return false;
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

/** Plages réservées (RFC1918, loopback, CGNAT…) : inutile de pivoter dessus. */
export function isPrivateIpv4(value) {
  const parts = String(value).split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}
