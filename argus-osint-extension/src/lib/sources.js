/**
 * Catalogue des sources OSINT.
 *
 * Chaque source est un simple constructeur d'URL : Argus n'interroge jamais un
 * service tiers en arrière-plan, il ouvre un onglet à la demande de l'analyste.
 * C'est ce qui permet de fonctionner sans clé d'API, sans compte et sans fuite
 * silencieuse d'indicateurs.
 *
 * Choix déontologiques (voir README) :
 *  - pas de reconnaissance faciale de personnes physiques ;
 *  - pas de service dont la finalité première est de restituer des mots de
 *    passe en clair issus de fuites.
 *
 * Module pur : aucune dépendance à l'API `chrome`, testable sous Node.
 */

const enc = encodeURIComponent;

/** Recherche Google générique (utilisée par les dorks). */
const g = (query) => `https://www.google.com/search?q=${enc(query)}`;

/** Groupes de types partageant les mêmes sources. */
export const HASH_TYPES = ['md5', 'sha1', 'sha256', 'sha512'];
export const IP_TYPES = ['ipv4', 'ipv6'];

/** Catégories affichées dans l'interface, dans l'ordre. */
export const CATEGORIES = {
  reputation: { label: 'Réputation & menaces', icon: '🛡️', order: 1 },
  infra: { label: 'Infrastructure', icon: '🛰️', order: 2 },
  registration: { label: 'Enregistrement & DNS', icon: '📇', order: 3 },
  archive: { label: 'Archives & historique', icon: '🗄️', order: 4 },
  search: { label: 'Moteurs de recherche', icon: '🔍', order: 5 },
  social: { label: 'Réseaux sociaux', icon: '👥', order: 6 },
  identity: { label: 'Identité & exposition', icon: '🪪', order: 7 },
  blockchain: { label: 'Blockchain', icon: '⛓️', order: 8 },
  vuln: { label: 'Vulnérabilités', icon: '🐞', order: 9 },
  geo: { label: 'Géolocalisation', icon: '🧭', order: 10 },
  sandbox: { label: 'Analyse de fichiers', icon: '🧪', order: 11 },
  dork: { label: 'Dorks Google', icon: '🎯', order: 12 },
};

/**
 * @typedef {object} Source
 * @property {string} id identifiant stable (utilisé pour l'activation/désactivation)
 * @property {string} name libellé affiché
 * @property {string} category clé de `CATEGORIES`
 * @property {string[]} types types d'entités pris en charge
 * @property {(value: string) => string} build construit l'URL de consultation
 * @property {string} [note] précision affichée en infobulle
 */

/** @type {Source[]} */
export const SOURCES = [
  /* ------------------------------------------------------------------- IP */
  { id: 'shodan-host', name: 'Shodan', category: 'infra', types: ['ipv4'], build: (v) => `https://www.shodan.io/host/${enc(v)}` },
  { id: 'censys-host', name: 'Censys', category: 'infra', types: ['ipv4'], build: (v) => `https://search.censys.io/hosts/${enc(v)}` },
  { id: 'onyphe', name: 'Onyphe', category: 'infra', types: [...IP_TYPES, 'domain'], build: (v) => `https://www.onyphe.io/search/?query=${enc(v)}` },
  { id: 'criminalip', name: 'Criminal IP', category: 'infra', types: ['ipv4'], build: (v) => `https://www.criminalip.io/asset/report/${enc(v)}` },
  { id: 'internetdb', name: 'Shodan InternetDB (JSON)', category: 'infra', types: ['ipv4'], build: (v) => `https://internetdb.shodan.io/${enc(v)}`, note: 'Réponse JSON brute, sans compte' },
  { id: 'bgp-he-ip', name: 'Hurricane Electric BGP', category: 'infra', types: [...IP_TYPES], build: (v) => `https://bgp.he.net/ip/${enc(v)}` },
  { id: 'ripestat', name: 'RIPEstat', category: 'infra', types: [...IP_TYPES, 'asn'], build: (v) => `https://stat.ripe.net/app/launchpad/S1_${enc(v)}` },
  { id: 'ipinfo', name: 'IPinfo', category: 'infra', types: [...IP_TYPES, 'asn'], build: (v) => `https://ipinfo.io/${enc(v)}` },
  { id: 'dbip', name: 'DB-IP', category: 'geo', types: [...IP_TYPES], build: (v) => `https://db-ip.com/${enc(v)}` },
  { id: 'arin-rdap', name: 'ARIN RDAP', category: 'registration', types: [...IP_TYPES, 'asn'], build: (v) => `https://search.arin.net/rdap/?query=${enc(v)}` },
  { id: 'abuseipdb', name: 'AbuseIPDB', category: 'reputation', types: [...IP_TYPES], build: (v) => `https://www.abuseipdb.com/check/${enc(v)}` },
  { id: 'greynoise', name: 'GreyNoise', category: 'reputation', types: ['ipv4'], build: (v) => `https://viz.greynoise.io/ip/${enc(v)}` },
  { id: 'mxtoolbox-bl', name: 'MXToolbox (blacklists)', category: 'reputation', types: ['ipv4', 'domain'], build: (v) => `https://mxtoolbox.com/SuperTool.aspx?action=blacklist%3a${enc(v)}` },

  /* -------------------------------------------------- réputation multi-type */
  {
    id: 'virustotal',
    name: 'VirusTotal',
    category: 'reputation',
    types: [...IP_TYPES, 'domain', 'url', ...HASH_TYPES],
    build: (v, type) => {
      if (IP_TYPES.includes(type)) return `https://www.virustotal.com/gui/ip-address/${enc(v)}`;
      if (type === 'domain') return `https://www.virustotal.com/gui/domain/${enc(v)}`;
      if (HASH_TYPES.includes(type)) return `https://www.virustotal.com/gui/file/${enc(v)}`;
      return `https://www.virustotal.com/gui/search/${enc(v)}`;
    },
  },
  {
    id: 'otx',
    name: 'AlienVault OTX',
    category: 'reputation',
    types: ['ipv4', 'ipv6', 'domain', 'url', ...HASH_TYPES],
    build: (v, type) => {
      const kind = type === 'ipv4' ? 'ip' : type === 'ipv6' ? 'ipv6' : type === 'domain' ? 'domain' : type === 'url' ? 'url' : 'file';
      return `https://otx.alienvault.com/indicator/${kind}/${enc(v)}`;
    },
  },
  { id: 'pulsedive', name: 'Pulsedive', category: 'reputation', types: [...IP_TYPES, 'domain', 'url', ...HASH_TYPES], build: (v) => `https://pulsedive.com/indicator/?ioc=${enc(v)}` },
  { id: 'threatfox', name: 'ThreatFox (abuse.ch)', category: 'reputation', types: [...IP_TYPES, 'domain', 'url', ...HASH_TYPES], build: (v) => `https://threatfox.abuse.ch/browse.php?search=ioc%3A${enc(v)}` },
  { id: 'talos', name: 'Cisco Talos', category: 'reputation', types: ['ipv4', 'domain'], build: (v) => `https://talosintelligence.com/reputation_center/lookup?search=${enc(v)}` },
  { id: 'urlscan', name: 'urlscan.io', category: 'reputation', types: [...IP_TYPES, 'domain', 'url'], build: (v, type) => (type === 'domain' ? `https://urlscan.io/domain/${enc(v)}` : `https://urlscan.io/search/#${enc(`"${v}"`)}`) },
  { id: 'urlvoid', name: 'URLVoid', category: 'reputation', types: ['domain'], build: (v) => `https://www.urlvoid.com/scan/${enc(v)}/` },
  { id: 'gsb', name: 'Google Safe Browsing', category: 'reputation', types: ['domain', 'url'], build: (v) => `https://transparencyreport.google.com/safe-browsing/search?url=${enc(v)}` },
  { id: 'sucuri', name: 'Sucuri SiteCheck', category: 'reputation', types: ['domain', 'url'], build: (v) => `https://sitecheck.sucuri.net/results/${enc(v)}` },

  /* --------------------------------------------------------------- domaine */
  { id: 'whois', name: 'Whois (who.is)', category: 'registration', types: ['domain'], build: (v) => `https://who.is/whois/${enc(v)}` },
  { id: 'icann', name: 'ICANN Lookup', category: 'registration', types: ['domain'], build: (v) => `https://lookup.icann.org/en/lookup?q=${enc(v)}` },
  { id: 'crtsh', name: 'crt.sh (certificats)', category: 'registration', types: ['domain'], build: (v) => `https://crt.sh/?q=${enc(`%.${v}`)}`, note: 'Révèle souvent des sous-domaines oubliés' },
  { id: 'securitytrails', name: 'SecurityTrails', category: 'registration', types: ['domain'], build: (v) => `https://securitytrails.com/domain/${enc(v)}/dns` },
  { id: 'dnslytics', name: 'DNSlytics', category: 'registration', types: ['domain', 'ipv4'], build: (v) => `https://dnslytics.com/domain/${enc(v)}` },
  { id: 'robtex', name: 'Robtex', category: 'registration', types: ['domain', 'ipv4'], build: (v) => `https://www.robtex.com/dns-lookup/${enc(v)}` },
  { id: 'rapiddns', name: 'RapidDNS (sous-domaines)', category: 'registration', types: ['domain'], build: (v) => `https://rapiddns.io/subdomain/${enc(v)}?full=1` },
  { id: 'viewdns-reverseip', name: 'ViewDNS (reverse IP)', category: 'registration', types: ['domain', 'ipv4'], build: (v) => `https://viewdns.info/reverseip/?host=${enc(v)}&t=1` },
  { id: 'shodan-hostname', name: 'Shodan (hostname)', category: 'infra', types: ['domain'], build: (v) => `https://www.shodan.io/search?query=${enc(`hostname:${v}`)}` },
  { id: 'censys-domain', name: 'Censys (recherche)', category: 'infra', types: ['domain'], build: (v) => `https://search.censys.io/search?resource=hosts&q=${enc(v)}` },
  { id: 'netcraft', name: 'Netcraft Site Report', category: 'infra', types: ['domain'], build: (v) => `https://sitereport.netcraft.com/?url=${enc(v)}` },
  { id: 'builtwith', name: 'BuiltWith', category: 'infra', types: ['domain'], build: (v) => `https://builtwith.com/${enc(v)}` },
  { id: 'similarweb', name: 'SimilarWeb', category: 'infra', types: ['domain'], build: (v) => `https://www.similarweb.com/website/${enc(v)}/` },
  { id: 'hunter-domain', name: 'Hunter.io (e-mails du domaine)', category: 'identity', types: ['domain'], build: (v) => `https://hunter.io/search/${enc(v)}` },

  /* -------------------------------------------------------------- archives */
  { id: 'wayback', name: 'Wayback Machine', category: 'archive', types: ['domain', 'url'], build: (v, type) => (type === 'url' ? `https://web.archive.org/web/2/${v}` : `https://web.archive.org/web/*/${enc(v)}/*`) },
  { id: 'archive-today', name: 'archive.today', category: 'archive', types: ['domain', 'url'], build: (v) => `https://archive.ph/newest/${v}` },
  { id: 'cdx', name: 'Wayback CDX (URLs indexées)', category: 'archive', types: ['domain'], build: (v) => `https://web.archive.org/cdx/search/cdx?url=${enc(v)}&matchType=domain&fl=original&collapse=urlkey&limit=1000`, note: 'Liste brute des URL connues — utile pour repérer des chemins oubliés' },

  /* --------------------------------------------------------------- e-mail */
  { id: 'hibp', name: 'Have I Been Pwned', category: 'identity', types: ['email'], build: (v) => `https://haveibeenpwned.com/account/${enc(v)}` },
  { id: 'emailrep', name: 'EmailRep', category: 'identity', types: ['email'], build: (v) => `https://emailrep.io/${enc(v)}` },
  { id: 'hunter-verify', name: 'Hunter.io (vérification)', category: 'identity', types: ['email'], build: (v) => `https://hunter.io/email-verifier/${enc(v)}` },
  { id: 'epieos', name: 'Epieos', category: 'identity', types: ['email', 'phone'], build: (v) => `https://epieos.com/?q=${enc(v)}` },
  { id: 'intelx', name: 'Intelligence X', category: 'identity', types: ['email', 'domain', 'ipv4', 'username', 'text', 'onion'], build: (v) => `https://intelx.io/?s=${enc(v)}` },

  /* ------------------------------------------------------------ pseudonyme */
  { id: 'whatsmyname', name: 'WhatsMyName', category: 'identity', types: ['username'], build: (v) => `https://whatsmyname.app/?q=${enc(v)}`, note: 'Balayage de centaines de plateformes' },
  { id: 'instantusername', name: 'Instant Username', category: 'identity', types: ['username'], build: (v) => `https://instantusername.com/#/${enc(v)}` },
  { id: 'github-user', name: 'GitHub', category: 'social', types: ['username'], build: (v) => `https://github.com/${enc(v)}` },
  { id: 'gitlab-user', name: 'GitLab', category: 'social', types: ['username'], build: (v) => `https://gitlab.com/${enc(v)}` },
  { id: 'x-user', name: 'X / Twitter', category: 'social', types: ['username'], build: (v) => `https://x.com/${enc(v)}` },
  { id: 'instagram-user', name: 'Instagram', category: 'social', types: ['username'], build: (v) => `https://www.instagram.com/${enc(v)}/` },
  { id: 'tiktok-user', name: 'TikTok', category: 'social', types: ['username'], build: (v) => `https://www.tiktok.com/@${enc(v)}` },
  { id: 'reddit-user', name: 'Reddit', category: 'social', types: ['username'], build: (v) => `https://www.reddit.com/user/${enc(v)}` },
  { id: 'telegram-user', name: 'Telegram', category: 'social', types: ['username'], build: (v) => `https://t.me/${enc(v)}` },
  { id: 'youtube-user', name: 'YouTube', category: 'social', types: ['username'], build: (v) => `https://www.youtube.com/@${enc(v)}` },
  { id: 'twitch-user', name: 'Twitch', category: 'social', types: ['username'], build: (v) => `https://www.twitch.tv/${enc(v)}` },
  { id: 'keybase-user', name: 'Keybase', category: 'social', types: ['username'], build: (v) => `https://keybase.io/${enc(v)}` },
  { id: 'steam-user', name: 'Steam', category: 'social', types: ['username'], build: (v) => `https://steamcommunity.com/id/${enc(v)}` },
  { id: 'hn-user', name: 'Hacker News', category: 'social', types: ['username'], build: (v) => `https://news.ycombinator.com/user?id=${enc(v)}` },
  { id: 'linkedin-search', name: 'LinkedIn (recherche)', category: 'social', types: ['username', 'text', 'email'], build: (v) => `https://www.linkedin.com/search/results/all/?keywords=${enc(v)}` },
  { id: 'facebook-search', name: 'Facebook (recherche)', category: 'social', types: ['username', 'text'], build: (v) => `https://www.facebook.com/search/top?q=${enc(v)}` },
  { id: 'mastodon-search', name: 'Mastodon (recherche)', category: 'social', types: ['username', 'text'], build: (v) => `https://mastodon.social/search?q=${enc(v)}` },
  { id: 'bluesky-search', name: 'Bluesky (recherche)', category: 'social', types: ['username', 'text'], build: (v) => `https://bsky.app/search?q=${enc(v)}` },
  { id: 'x-search', name: 'X (recherche)', category: 'social', types: ['text', 'username', 'domain', 'email'], build: (v) => `https://x.com/search?q=${enc(v)}&f=live` },
  { id: 'reddit-search', name: 'Reddit (recherche)', category: 'social', types: ['text', 'domain', 'username'], build: (v) => `https://www.reddit.com/search/?q=${enc(v)}` },

  /* ------------------------------------------------------------- fichiers */
  { id: 'malwarebazaar', name: 'MalwareBazaar', category: 'sandbox', types: HASH_TYPES, build: (v) => `https://bazaar.abuse.ch/browse.php?search=hash%3A${enc(v)}` },
  { id: 'hybrid-analysis', name: 'Hybrid Analysis', category: 'sandbox', types: HASH_TYPES, build: (v) => `https://www.hybrid-analysis.com/search?query=${enc(v)}` },
  { id: 'triage', name: 'Hatching Triage', category: 'sandbox', types: HASH_TYPES, build: (v) => `https://tria.ge/s/${enc(v)}` },
  { id: 'joesandbox', name: 'Joe Sandbox', category: 'sandbox', types: HASH_TYPES, build: (v) => `https://www.joesandbox.com/search?q=${enc(v)}` },
  { id: 'opentip', name: 'Kaspersky OpenTIP', category: 'sandbox', types: [...HASH_TYPES, 'domain', 'ipv4', 'url'], build: (v) => `https://opentip.kaspersky.com/${enc(v)}/results` },
  { id: 'filescan', name: 'Filescan.io', category: 'sandbox', types: HASH_TYPES, build: (v) => `https://www.filescan.io/search-result?query=${enc(v)}` },

  /* ----------------------------------------------------------- blockchain */
  { id: 'blockchain-com', name: 'Blockchain.com', category: 'blockchain', types: ['btc'], build: (v) => `https://www.blockchain.com/explorer/addresses/btc/${enc(v)}` },
  { id: 'mempool', name: 'mempool.space', category: 'blockchain', types: ['btc'], build: (v) => `https://mempool.space/address/${enc(v)}` },
  { id: 'blockchair-btc', name: 'Blockchair (BTC)', category: 'blockchain', types: ['btc'], build: (v) => `https://blockchair.com/bitcoin/address/${enc(v)}` },
  { id: 'oxt', name: 'OXT (clustering)', category: 'blockchain', types: ['btc'], build: (v) => `https://oxt.me/address/${enc(v)}` },
  { id: 'etherscan', name: 'Etherscan', category: 'blockchain', types: ['eth'], build: (v) => `https://etherscan.io/address/${enc(v)}` },
  { id: 'ethplorer', name: 'Ethplorer', category: 'blockchain', types: ['eth'], build: (v) => `https://ethplorer.io/address/${enc(v)}` },
  { id: 'arkham', name: 'Arkham Intelligence', category: 'blockchain', types: ['eth', 'btc'], build: (v) => `https://intel.arkm.com/explorer/address/${enc(v)}` },
  { id: 'chainabuse', name: 'Chainabuse (signalements)', category: 'blockchain', types: ['btc', 'eth', 'xmr'], build: (v) => `https://www.chainabuse.com/address/${enc(v)}` },
  { id: 'xmrchain', name: 'XMRChain', category: 'blockchain', types: ['xmr'], build: (v) => `https://xmrchain.net/search?value=${enc(v)}` },
  { id: 'openiban', name: 'OpenIBAN (validation)', category: 'identity', types: ['iban'], build: (v) => `https://openiban.com/validate/${enc(v)}?getBIC=true&validateBankCode=true` },

  /* -------------------------------------------------------- vulnérabilités */
  { id: 'nvd', name: 'NVD (NIST)', category: 'vuln', types: ['cve'], build: (v) => `https://nvd.nist.gov/vuln/detail/${enc(v)}` },
  { id: 'cve-org', name: 'CVE.org', category: 'vuln', types: ['cve'], build: (v) => `https://www.cve.org/CVERecord?id=${enc(v)}` },
  { id: 'cvedetails', name: 'CVE Details', category: 'vuln', types: ['cve'], build: (v) => `https://www.cvedetails.com/cve/${enc(v)}/` },
  { id: 'cisa-kev', name: 'CISA KEV', category: 'vuln', types: ['cve'], build: (v) => `https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext=${enc(v)}`, note: 'Vulnérabilité activement exploitée ?' },
  { id: 'epss', name: 'EPSS (FIRST)', category: 'vuln', types: ['cve'], build: (v) => `https://api.first.org/data/v1/epss?cve=${enc(v)}`, note: 'Score de probabilité d\'exploitation (JSON)' },
  { id: 'exploitdb', name: 'Exploit-DB', category: 'vuln', types: ['cve'], build: (v) => `https://www.exploit-db.com/search?cve=${enc(v)}` },
  { id: 'vulners', name: 'Vulners', category: 'vuln', types: ['cve'], build: (v) => `https://vulners.com/search?query=${enc(v)}` },
  { id: 'github-cve', name: 'GitHub (PoC)', category: 'vuln', types: ['cve'], build: (v) => `https://github.com/search?q=${enc(v)}&type=repositories` },

  /* ------------------------------------------------------------------ ASN */
  { id: 'bgp-he-asn', name: 'Hurricane Electric (ASN)', category: 'infra', types: ['asn'], build: (v) => `https://bgp.he.net/${enc(v)}` },
  { id: 'bgpview', name: 'BGPView', category: 'infra', types: ['asn'], build: (v) => `https://bgpview.io/asn/${enc(String(v).replace(/^AS/i, ''))}` },
  { id: 'shodan-asn', name: 'Shodan (ASN)', category: 'infra', types: ['asn'], build: (v) => `https://www.shodan.io/search?query=${enc(`asn:${String(v).toUpperCase()}`)}` },

  /* ------------------------------------------------------------------ MAC */
  { id: 'maclookup', name: 'MAC Lookup', category: 'infra', types: ['mac'], build: (v) => `https://maclookup.app/search/result?mac=${enc(v)}` },
  { id: 'macvendors', name: 'macvendors', category: 'infra', types: ['mac'], build: (v) => `https://api.macvendors.com/${enc(v)}` },

  /* ---------------------------------------------------------- coordonnées */
  { id: 'gmaps', name: 'Google Maps', category: 'geo', types: ['coords'], build: (v) => `https://www.google.com/maps/search/?api=1&query=${enc(v)}` },
  { id: 'osm', name: 'OpenStreetMap', category: 'geo', types: ['coords'], build: (v) => { const [lat, lon] = splitCoords(v); return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`; } },
  { id: 'bingmaps', name: 'Bing Maps (vue oblique)', category: 'geo', types: ['coords'], build: (v) => { const [lat, lon] = splitCoords(v); return `https://www.bing.com/maps?cp=${lat}~${lon}&lvl=18&style=h`; } },
  { id: 'yandexmaps', name: 'Yandex Maps', category: 'geo', types: ['coords'], build: (v) => { const [lat, lon] = splitCoords(v); return `https://yandex.com/maps/?ll=${lon}%2C${lat}&z=17`; } },
  { id: 'mapillary', name: 'Mapillary (photos au sol)', category: 'geo', types: ['coords'], build: (v) => { const [lat, lon] = splitCoords(v); return `https://www.mapillary.com/app/?lat=${lat}&lng=${lon}&z=17`; } },
  { id: 'suncalc', name: 'SunCalc (ombres/heure)', category: 'geo', types: ['coords'], build: (v) => { const [lat, lon] = splitCoords(v); return `https://www.suncalc.org/#/${lat},${lon},15/`; }, note: 'Chronolocalisation à partir des ombres' },
  { id: 'zoomearth', name: 'Zoom Earth (satellite)', category: 'geo', types: ['coords'], build: (v) => { const [lat, lon] = splitCoords(v); return `https://zoom.earth/#view=${lat},${lon},15z`; } },

  /* ---------------------------------------------------------------- onion */
  { id: 'ahmia', name: 'Ahmia (Tor)', category: 'search', types: ['onion', 'text'], build: (v) => `https://ahmia.fi/search/?q=${enc(v)}` },

  /* --------------------------------------------------- moteurs génériques */
  { id: 'google', name: 'Google', category: 'search', types: ['text', 'username', 'email', 'domain', 'ipv4', 'phone', ...HASH_TYPES, 'btc', 'eth', 'cve'], build: (v) => g(`"${v}"`) },
  { id: 'bing', name: 'Bing', category: 'search', types: ['text', 'username', 'email', 'domain'], build: (v) => `https://www.bing.com/search?q=${enc(`"${v}"`)}` },
  { id: 'duckduckgo', name: 'DuckDuckGo', category: 'search', types: ['text', 'username', 'email', 'domain'], build: (v) => `https://duckduckgo.com/?q=${enc(`"${v}"`)}` },
  { id: 'yandex', name: 'Yandex', category: 'search', types: ['text', 'username', 'email', 'domain'], build: (v) => `https://yandex.com/search/?text=${enc(`"${v}"`)}`, note: 'Indexation différente des moteurs occidentaux' },
  { id: 'brave', name: 'Brave Search', category: 'search', types: ['text', 'username', 'email', 'domain'], build: (v) => `https://search.brave.com/search?q=${enc(`"${v}"`)}` },
  { id: 'mojeek', name: 'Mojeek', category: 'search', types: ['text', 'username', 'domain'], build: (v) => `https://www.mojeek.com/search?q=${enc(`"${v}"`)}`, note: 'Index indépendant' },
  { id: 'startpage', name: 'Startpage', category: 'search', types: ['text', 'username', 'email', 'domain'], build: (v) => `https://www.startpage.com/sp/search?query=${enc(`"${v}"`)}` },
  { id: 'grep-app', name: 'grep.app (code public)', category: 'search', types: ['text', 'domain', 'email', 'ipv4'], build: (v) => `https://grep.app/search?q=${enc(v)}` },
  { id: 'github-code', name: 'GitHub (code)', category: 'search', types: ['text', 'domain', 'email', 'ipv4', ...HASH_TYPES], build: (v) => `https://github.com/search?q=${enc(`"${v}"`)}&type=code` },

  /* ----------------------------------------------------------- images/URL */
  { id: 'lens', name: 'Google Lens (par URL)', category: 'search', types: ['url'], build: (v) => `https://lens.google.com/uploadbyurl?url=${enc(v)}`, note: 'Recherche inversée sur une image pointée par l\'URL' },
  { id: 'yandex-img', name: 'Yandex Images (par URL)', category: 'search', types: ['url'], build: (v) => `https://yandex.com/images/search?rpt=imageview&url=${enc(v)}` },
  { id: 'tineye', name: 'TinEye (par URL)', category: 'search', types: ['url'], build: (v) => `https://tineye.com/search?url=${enc(v)}` },

  /* ------------------------------------------------------------- téléphone */
  { id: 'numlookup', name: 'NumLookup', category: 'identity', types: ['phone'], build: (v) => `https://www.numlookup.com/?number=${enc(v)}` },
  { id: 'wa-me', name: 'WhatsApp (existence)', category: 'social', types: ['phone'], build: (v) => `https://wa.me/${enc(String(v).replace(/\D/g, ''))}` },

  /* ------------------------------------------------------------ dorks 🎯 */
  { id: 'dork-site', name: 'Pages indexées (site:)', category: 'dork', types: ['domain'], build: (v) => g(`site:${v}`) },
  { id: 'dork-docs', name: 'Documents exposés', category: 'dork', types: ['domain'], build: (v) => g(`site:${v} (filetype:pdf OR filetype:xlsx OR filetype:docx OR filetype:csv)`) },
  { id: 'dork-index', name: 'Répertoires ouverts', category: 'dork', types: ['domain'], build: (v) => g(`site:${v} intitle:"index of"`) },
  { id: 'dork-login', name: 'Portails d\'authentification', category: 'dork', types: ['domain'], build: (v) => g(`site:${v} (inurl:login OR inurl:admin OR inurl:signin)`) },
  { id: 'dork-config', name: 'Fichiers de configuration', category: 'dork', types: ['domain'], build: (v) => g(`site:${v} (ext:env OR ext:cfg OR ext:ini OR ext:log OR ext:bak OR ext:sql)`) },
  { id: 'dork-subdomains', name: 'Sous-domaines indexés', category: 'dork', types: ['domain'], build: (v) => g(`site:*.${v} -site:www.${v}`) },
  { id: 'dork-mentions', name: 'Mentions hors du site', category: 'dork', types: ['domain'], build: (v) => g(`"${v}" -site:${v}`) },
  { id: 'dork-paste', name: 'Sites de collage (paste)', category: 'dork', types: ['domain', 'email', 'username', 'ipv4'], build: (v) => g(`"${v}" (site:pastebin.com OR site:ghostbin.com OR site:justpaste.it OR site:controlc.com)`) },
  { id: 'dork-code', name: 'Fuites dans du code public', category: 'dork', types: ['domain', 'email'], build: (v) => g(`"${v}" (site:github.com OR site:gitlab.com OR site:bitbucket.org)`) },
  { id: 'dork-cloud', name: 'Stockage cloud exposé', category: 'dork', types: ['domain'], build: (v) => g(`"${v}" (site:s3.amazonaws.com OR site:blob.core.windows.net OR site:storage.googleapis.com)`) },
  { id: 'dork-docs-collab', name: 'Documents collaboratifs publics', category: 'dork', types: ['domain', 'email', 'text'], build: (v) => g(`"${v}" (site:docs.google.com OR site:trello.com OR site:notion.site)`) },
  { id: 'dork-employees', name: 'Profils LinkedIn liés', category: 'dork', types: ['domain', 'text'], build: (v) => g(`site:linkedin.com/in "${v}"`) },
  { id: 'dork-email-social', name: 'Traces sur les réseaux', category: 'dork', types: ['email', 'username', 'phone'], build: (v) => g(`"${v}" (site:x.com OR site:facebook.com OR site:instagram.com OR site:reddit.com OR site:t.me)`) },
  { id: 'dork-cv', name: 'CV et annuaires', category: 'dork', types: ['email', 'phone', 'text'], build: (v) => g(`"${v}" (filetype:pdf OR filetype:doc OR filetype:docx) (cv OR resume OR curriculum)`) },
];

/** Sépare une chaîne « lat,lon » en deux nombres exploitables. */
export function splitCoords(value) {
  const [lat = '0', lon = '0'] = String(value).split(',').map((part) => part.trim());
  return [lat, lon];
}

/** Index par identifiant. */
export const SOURCES_BY_ID = new Map(SOURCES.map((source) => [source.id, source]));

/**
 * Sources applicables à un type d'entité.
 * @param {string} type
 * @param {{disabled?: string[], custom?: Source[]}} [options]
 */
export function sourcesFor(type, options = {}) {
  const disabled = new Set(options.disabled ?? []);
  const custom = (options.custom ?? []).map(compileCustomSource).filter(Boolean);
  return [...SOURCES, ...custom]
    .filter((source) => source.types.includes(type) && !disabled.has(source.id))
    .sort((a, b) => (CATEGORIES[a.category]?.order ?? 99) - (CATEGORIES[b.category]?.order ?? 99) || a.name.localeCompare(b.name));
}

/** Regroupe des sources par catégorie, dans l'ordre d'affichage. */
export function groupByCategory(sources) {
  const groups = new Map();
  for (const source of sources) {
    if (!groups.has(source.category)) groups.set(source.category, []);
    groups.get(source.category).push(source);
  }
  return [...groups.entries()]
    .sort((a, b) => (CATEGORIES[a[0]]?.order ?? 99) - (CATEGORIES[b[0]]?.order ?? 99))
    .map(([category, items]) => ({
      category,
      label: CATEGORIES[category]?.label ?? category,
      icon: CATEGORIES[category]?.icon ?? '•',
      items,
    }));
}

/**
 * Transforme une source personnalisée `{id, name, types, template}` en source
 * exécutable. Le gabarit accepte `{q}` (encodé) et `{raw}` (brut).
 */
export function compileCustomSource(definition) {
  if (!definition?.template || !definition?.id) return null;
  const template = String(definition.template);
  if (!/^https?:\/\//i.test(template)) return null;
  return {
    id: definition.id,
    name: definition.name || definition.id,
    category: definition.category && CATEGORIES[definition.category] ? definition.category : 'search',
    types: Array.isArray(definition.types) && definition.types.length ? definition.types : ['text'],
    custom: true,
    note: definition.note,
    build: (value) => template.replace(/\{q\}/g, enc(value)).replace(/\{raw\}/g, value),
  };
}

/** Construit l'URL d'une source pour une valeur et un type donnés. */
export function buildUrl(source, value, type) {
  try {
    const url = source.build(value, type);
    return /^https?:\/\//i.test(url) ? url : null;
  } catch {
    return null;
  }
}
