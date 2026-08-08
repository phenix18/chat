/* ===================================================================
   ANALYSTE — logique applicative (vanilla JS, sans dépendance)
   Reprend fidèlement le contenu et le style du design d'origine, et
   transforme les 9 maquettes en un vrai parcours mobile navigable.
   =================================================================== */
'use strict';

/* ----------------------------- DONNÉES ----------------------------- */
const CASE = { id: 'CASE-2024-0417', examiner: 'L. Bertrand', device: 'Samsung Galaxy S22 · Android 14', imei: '35•••••••••2891', sha: '4e1a…9f0c', date: '17/04/2024 14:32' };

const EXTRACTION_TYPES = [
  { id: 'complete', name: 'Extraction complète', desc: 'Mémoire active, données supprimées récupérables, systèmes de fichiers', time: '2h 40', size: '128 Go' },
  { id: 'rapide',   name: 'Extraction rapide',   desc: 'Données actives uniquement, sans analyse approfondie',                 time: '18 min', size: '22 Go' },
  { id: 'ciblee',   name: 'Extraction ciblée',   desc: 'Modules sélectionnés uniquement',                                     time: '45 min', size: '—' },
];

const MODULES = ['Contacts', 'Messages / SMS', "Journal d'appels", 'Médias', 'Applications', 'Système & logs'];

const CATEGORIES = [
  { icon: '👤', label: 'Contacts',     count: '342',    deleted: 12,   target: null },
  { icon: '💬', label: 'Messages',     count: '1,204',  deleted: 87,   target: 'messages' },
  { icon: '📞', label: 'Appels',       count: '89',     deleted: 6,    target: null },
  { icon: '🖼', label: 'Médias',       count: '12,847', deleted: 1024, target: null },
  { icon: '📱', label: 'Applications', count: '64',     deleted: 3,    target: null },
  { icon: '🗺', label: 'Localisation', count: '1347',   deleted: 10,   target: null },
];

const MESSAGES = [
  { id: 0, contact: 'Marine Dubois',       phone: '+33 6 12 34 56 78', preview: "On se retrouve à l'entrepôt à 22h, apporte le sac.", time: '14/03 21:47', full: '14/03/2024 21:47:12', app: 'SMS',      status: 'SUPPRIMÉ', src: 'mmssms.db', offset: '0x4A2F10', method: 'Carving free-list', hash: '7c4e…21ab' },
  { id: 1, contact: 'Contact inconnu',     phone: '—',                 preview: 'Colis reçu, tout est en ordre.',                     time: '15/03 09:12', full: '15/03/2024 09:12:03', app: 'WhatsApp', status: 'ACTIF',    src: 'msgstore.db', offset: '0x1F80A2', method: 'Lecture directe', hash: 'b1d0…77e2' },
  { id: 2, contact: 'J. Moreau',           phone: '+33 6 45 11 09 22', preview: 'Tu confirmes le rendez-vous de vendredi ?',          time: '16/03 18:03', full: '16/03/2024 18:03:41', app: 'SMS',      status: 'ACTIF',    src: 'mmssms.db', offset: '0x4A9C40', method: 'Lecture directe', hash: 'a0c9…4d11' },
  { id: 3, contact: '+33 6 98 77 21 40',   phone: '+33 6 98 77 21 40', preview: 'Supprime cette conversation après lecture.',        time: '16/03 22:51', full: '16/03/2024 22:51:07', app: 'Telegram', status: 'SUPPRIMÉ', src: 'cache4.db',   offset: '0x0B12E8', method: 'Carving free-list', hash: '3e77…90aa' },
  { id: 4, contact: 'Sophie L.',           phone: '+33 6 22 88 34 71', preview: 'Rappel : rendez-vous demain 10h.',                   time: '17/03 08:20', full: '17/03/2024 08:20:55', app: 'SMS',      status: 'ACTIF',    src: 'mmssms.db', offset: '0x4B1002', method: 'Lecture directe', hash: 'cc21…8f3d' },
  { id: 5, contact: 'Contact inconnu',     phone: '—',                 preview: 'Transfert effectué, code 4471.',                     time: '17/03 23:04', full: '17/03/2024 23:04:18', app: 'Signal',   status: 'SUPPRIMÉ', src: 'signal.db',  offset: '0x2C77F0', method: 'Carving free-list', hash: 'f5a2…0b19' },
];

const REPORT_SECTIONS = [
  { label: 'Résumé du dossier',              count: '1 page', on: true },
  { label: 'Contacts',                       count: '342',    on: true },
  { label: 'Messages & conversations',       count: '1,204',  on: true },
  { label: "Journal d'appels",               count: '89',     on: true },
  { label: 'Médias (images, vidéos)',        count: '12,847', on: false },
  { label: 'Éléments supprimés récupérés',   count: '1,142',  on: true },
];

const LOCKED_METHODS = [
  { name: 'Extraction ISP (In-System Programming)', desc: 'Lecture directe de la puce mémoire via les points de test de la carte mère, sans désoudure. Contourne le verrouillage écran.', invasive: 'Moyenne', success: '~85%', tag: 'AVANCÉ', level: 'avance' },
  { name: 'JTAG', desc: "Accès via port de débogage du chipset. Utile sur appareils Android plus anciens, écran cassé y compris.", invasive: 'Moyenne', success: '~75%', tag: 'AVANCÉ', level: 'avance' },
  { name: 'Chip-off', desc: 'Désoudure de la puce NAND/eMMC et lecture sur lecteur dédié. Dernier recours si ISP/JTAG échouent.', invasive: 'Élevée — destructif', success: '~90%', tag: 'DESTRUCTIF', level: 'destructif' },
  { name: 'Contournement écran (OTG / affichage externe)', desc: "Sortie vidéo HDMI/USB-OTG et souris virtuelle pour piloter un écran tactile non fonctionnel sans ouvrir l'appareil.", invasive: 'Faible', success: '~60%', tag: 'NON INVASIF', level: 'faible' },
  { name: 'Extraction cloud / sauvegardes', desc: 'Récupération via compte iCloud/Google associé si les identifiants ou un jeton de session sont disponibles.', invasive: 'Aucune', success: 'Variable', tag: 'NON INVASIF', level: 'faible' },
];

/* ------------------------------ ÉTAT ------------------------------- */
const state = {
  screen: 'consent',
  ack: false,
  stack: [],
  selectedType: 'complete',
  modules: MODULES.map((_, i) => i < 4),   // 4 premiers cochés
  connMethod: 'usb',
  statusFilter: 'tous',                    // tous | actif | supprime
  keyword: '',
  filterStatus: 'tous',
  filterApps: { 'SMS natif': true, WhatsApp: false, Telegram: false, Signal: false },
  reportSections: REPORT_SECTIONS.map(s => s.on),
  reportFormat: 'pdf',
  detailMsg: 0,
};

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));

/* ---------------------------- ÉCRANS ------------------------------- */
const screens = {};

/* 00 — Autorisation & consentement (écran d'accueil) */
screens.consent = () => `
  <div class="screen-inner">
    <div class="consent">
      <div class="consent-badge">DÉMONSTRATION</div>
      <div class="consent-logo">ANALYSTE</div>
      <div class="consent-title">Autorisation &amp; consentement</div>
      <p class="consent-lead">
        Cette maquette illustre une interface de forensique mobile.
        Un examen réel ne peut se faire que sur un appareil que vous
        possédez, ou dans un cadre légal (mandat, réquisition), avec le
        consentement du détenteur et une chaîne de possession documentée.
      </p>
      <ul class="consent-list">
        <li><span>✓</span> J'agis sur un appareil m'appartenant ou que je suis légalement autorisé à examiner.</li>
        <li><span>✓</span> Le détenteur déverrouille et approuve lui-même la connexion.</li>
        <li><span>✓</span> Aucun contournement de verrouillage ni accès à l'insu de la personne.</li>
      </ul>
      <button class="ack ${state.ack ? 'on' : ''}" data-ack="1">
        <span class="ack-box">${state.ack ? '✓' : ''}</span>
        <span>Je dispose de l'autorisation et du consentement requis.</span>
      </button>
      <div class="consent-note">Rappel : toutes les données affichées ensuite (dossier, messages, IMEI…) sont <b>fictives</b>.</div>
    </div>
    <div class="footer-cta">
      <button class="cta ${state.ack ? '' : 'disabled'}" ${state.ack ? 'data-go="connexion"' : 'disabled'}>Accéder à la démonstration</button>
    </div>
  </div>`;

/* 01 — Connexion */
screens.connexion = () => `
  <div class="screen-inner">
    <div class="hd">
      <div class="hd-eyebrow">NOUVEAU DOSSIER</div>
      <div class="hd-title">Connexion à l'appareil</div>
    </div>
    <div class="meta-card card">
      <div class="meta-line"><span class="meta-k">ID DOSSIER</span><span class="meta-v">${CASE.id}</span></div>
      <div class="meta-line"><span class="meta-k">EXAMINATEUR</span><span class="meta-v">${CASE.examiner}</span></div>
    </div>
    <div class="section-label">MÉTHODE DE CONNEXION</div>
    <div class="rows">
      ${[
        { id:'usb', ic:'🔌', t:'USB — Câble certifié', s:'Débit maximal, recommandé', dot:true, dis:false },
        { id:'wifi', ic:'📶', t:'Wi-Fi direct', s:'Débit réduit', dot:false, dis:true },
        { id:'bt', ic:'📡', t:'Bluetooth', s:'Appareils compatibles uniquement', dot:false, dis:true },
      ].map(m => `
        <button class="method ${state.connMethod===m.id?'sel':''} ${m.dis?'disabled':''}" data-conn="${m.id}" ${m.dis?'disabled':''}>
          <span class="method-ic">${m.ic}</span>
          <span class="method-body"><b>${m.t}</b><span>${m.s}</span></span>
          ${m.dot?'<span class="dot"></span>':''}
        </button>`).join('')}
    </div>
    <div class="detected" style="margin-top:16px;">
      <div class="k">APPAREIL DÉTECTÉ</div>
      <div class="v">${CASE.device}</div>
      <div class="s">IMEI ${CASE.imei}</div>
    </div>
    <div class="link-line"><button data-go="locked">Appareil verrouillé ou écran endommagé ?</button></div>
    <div class="footer-cta"><button class="cta" data-go="extraction">Établir la connexion</button></div>
  </div>`;

/* 02 — Type d'extraction */
screens.extraction = () => `
  <div class="screen-inner">
    <div class="hd">
      <div class="hd-eyebrow">SAMSUNG GALAXY S22</div>
      <div class="hd-title">Sélection de l'extraction</div>
    </div>
    <div class="rows">
      ${EXTRACTION_TYPES.map(t => `
        <button class="type-card ${state.selectedType===t.id?'sel':''}" data-type="${t.id}">
          <div class="type-head"><span class="type-name">${t.name}</span><span class="radio"></span></div>
          <div class="type-desc">${t.desc}</div>
          <div class="type-meta"><span>~${t.time}</span><span>${t.size}</span></div>
        </button>`).join('')}
    </div>
    <div class="section-label">MODULES DE DONNÉES</div>
    <div class="mod-grid">
      ${MODULES.map((label, i) => `
        <button class="mod ${state.modules[i]?'on':''}" data-mod="${i}">
          <span class="chk ${state.modules[i]?'on':''}">${state.modules[i]?'✓':''}</span>
          <span class="mod-label">${esc(label)}</span>
        </button>`).join('')}
    </div>
    <div class="footer-cta"><button class="cta" data-go="progression">Démarrer l'extraction</button></div>
  </div>`;

/* 03 — Progression */
screens.progression = () => `
  <div class="screen-inner">
    <div class="hd">
      <div class="hd-eyebrow" id="prog-eyebrow">EXTRACTION COMPLÈTE EN COURS</div>
      <div class="hd-title">Progression</div>
    </div>
    <div class="progress-top">
      <div class="ring" id="ring"><div class="ring-in" id="ring-pct">0%</div></div>
      <div class="progress-info">
        <div class="t1">Temps restant estimé</div>
        <div class="t2" id="prog-eta">01:00:00</div>
        <div class="t3" id="prog-bytes">0 Go / 128 Go traités</div>
      </div>
    </div>
    <div class="steps" id="steps">
      ${['Contacts','Messages / SMS',"Journal d'appels",'Médias','Récupération données supprimées']
        .map((n,i) => `<div class="step wait" data-step="${i}"><span class="name">${esc(n)}</span><span class="st">EN ATTENTE</span></div>`).join('')}
    </div>
    <div class="term" id="term"><div class="cur">&gt; initialisation…_</div></div>
    <div class="footer-cta row">
      <button class="cta ghost" id="prog-pause">Pause</button>
      <button class="cta danger" data-go="dashboard">Annuler</button>
    </div>
  </div>`;

/* 04 — Tableau de bord */
screens.dashboard = () => `
  <div class="screen-inner">
    <div class="hd">
      <div class="dash-head">
        <div>
          <div class="hd-eyebrow">${CASE.id}</div>
          <div class="hd-title" style="font-size:20px;">Galaxy S22 · ${CASE.examiner}</div>
        </div>
        <div class="badge-done">TERMINÉ</div>
      </div>
      <div class="hd-sub" style="font-family:var(--mono);">SHA-256 ${CASE.sha} · ${CASE.date}</div>
    </div>
    <div class="stat-grid">
      <div class="stat"><div class="n">15,893</div><div class="l">Éléments extraits</div></div>
      <div class="stat"><div class="n warn">1,142</div><div class="l">Récupérés (supprimés)</div></div>
    </div>
    <div class="section-label">CATÉGORIES</div>
    <div class="cat-grid">
      ${CATEGORIES.map((c,i) => `
        <button class="cat" data-cat="${i}">
          <span class="ic">${c.icon}</span>
          <span class="l">${c.label}</span>
          <span class="c">${c.count} · <span class="del">${c.deleted} suppr.</span></span>
        </button>`).join('')}
    </div>
    <div class="section-label">DOSSIERS RÉCENTS</div>
    <div class="recent">
      <div class="recent-row"><div><div class="a">CASE-2024-0398</div><div class="b">iPhone 13 · 02/04/2024</div></div><div class="chev">›</div></div>
      <div class="recent-row"><div><div class="a">CASE-2024-0355</div><div class="b">Pixel 7 · 21/03/2024</div></div><div class="chev">›</div></div>
    </div>
  </div>`;

/* 05 — Messages */
function filteredMessages() {
  let list = MESSAGES;
  if (state.statusFilter === 'actif')    list = list.filter(m => m.status === 'ACTIF');
  if (state.statusFilter === 'supprime') list = list.filter(m => m.status === 'SUPPRIMÉ');
  if (state.keyword.trim()) {
    const k = state.keyword.trim().toLowerCase();
    list = list.filter(m => (m.preview + ' ' + m.contact).toLowerCase().includes(k));
  }
  return list;
}
screens.messages = () => {
  const list = filteredMessages();
  const chip = (id, label) => `<button class="chip ${state.statusFilter===id?'sel':''}" data-filter="${id}">${label}</button>`;
  return `
  <div class="screen-inner">
    <div class="hd">
      <div class="hd-eyebrow">${CASE.id}</div>
      <div class="hd-title">Messages · 1,204</div>
    </div>
    <div class="searchbar">
      <div class="search-in">🔍 <input id="msg-search" placeholder="Rechercher un contenu…" value="${esc(state.keyword)}" autocomplete="off"></div>
      <button class="icon-btn" data-sheet="open" aria-label="Filtres avancés">⚙</button>
    </div>
    <div class="chips">${chip('tous','Tous')}${chip('actif','Actifs')}${chip('supprime','Supprimés')}</div>
    <div class="msg-list" id="msg-list">
      ${list.length ? list.map(m => `
        <button class="msg" data-msg="${m.id}">
          <div class="msg-top">
            <span class="msg-contact">${esc(m.contact)}</span>
            <span class="tag ${m.status==='SUPPRIMÉ'?'del':'act'}">${m.status}</span>
          </div>
          <div class="msg-preview">${esc(m.preview)}</div>
          <div class="msg-time">${m.time} · ${m.app}</div>
        </button>`).join('') : '<div class="empty">Aucun message pour ce filtre.</div>'}
    </div>
  </div>`;
};

/* 07 — Détail */
screens.detail = () => {
  const m = MESSAGES[state.detailMsg];
  return `
  <div class="screen-inner">
    <div class="topbar">
      <button class="back" data-back="1">‹ Messages</button>
      <span class="tag ${m.status==='SUPPRIMÉ'?'del':'act'}">${m.status==='SUPPRIMÉ'?'SUPPRIMÉ · RÉCUPÉRÉ':'ACTIF'}</span>
    </div>
    <div class="detail-quote">
      <div class="from">${esc(m.contact)} · ${esc(m.phone)}</div>
      <div class="body">« ${esc(m.preview)} »</div>
      <div class="ts">${m.full}</div>
    </div>
    <div class="section-label">MÉTADONNÉES</div>
    <div class="kv">
      <div class="kv-row"><span class="k">Source</span><span class="v">${esc(m.src)}</span></div>
      <div class="kv-row"><span class="k">Offset</span><span class="v">${m.offset}</span></div>
      <div class="kv-row"><span class="k">Application</span><span class="v">${m.app}</span></div>
      <div class="kv-row"><span class="k">Méthode récupération</span><span class="v">${esc(m.method)}</span></div>
      <div class="kv-row"><span class="k">Hash SHA-256</span><span class="v small">${m.hash}</span></div>
    </div>
    <div class="footer-cta row">
      <button class="cta ghost" data-toast="Élément marqué comme pertinent">🏷 Marquer</button>
      <button class="cta" data-toast="Ajouté au rapport RPT-0417-003">Ajouter au rapport</button>
    </div>
  </div>`;
};

/* 08 — Rapport */
screens.report = () => {
  const fmt = (id, label) => `<button class="fmt ${state.reportFormat===id?'sel':''}" data-fmt="${id}">${label}</button>`;
  return `
  <div class="screen-inner">
    <div class="hd">
      <div class="hd-eyebrow">${CASE.id}</div>
      <div class="hd-title">Générer le rapport</div>
    </div>
    <div class="section-label">SECTIONS À INCLURE</div>
    <div class="rows">
      ${REPORT_SECTIONS.map((s,i) => `
        <button class="sec-row ${state.reportSections[i]?'on':''}" data-sec="${i}">
          <span class="chk ${state.reportSections[i]?'on':''}">${state.reportSections[i]?'✓':''}</span>
          <span class="label">${esc(s.label)}</span>
          <span class="count">${s.count}</span>
        </button>`).join('')}
    </div>
    <div class="section-label">FORMAT D'EXPORT</div>
    <div class="fmt-row">${fmt('pdf','PDF')}${fmt('csv','CSV')}${fmt('raw','Export brut')}</div>
    <div class="section-label">TRAÇABILITÉ DU RAPPORT</div>
    <div class="kv">
      <div class="kv-row"><span class="k">N° de dossier</span><span class="v">${CASE.id}</span></div>
      <div class="kv-row"><span class="k">N° de rapport</span><span class="v">RPT-0417-003</span></div>
      <div class="kv-row"><span class="k">Généré le</span><span class="v">17/04/2024 16:08:52</span></div>
      <div class="kv-row"><span class="k">Hash SHA-256</span><span class="v small">4f2a91…c91e0b</span></div>
    </div>
    <div class="section-label">SIGNATURE</div>
    <div class="sign">
      <div><div class="k">Signature examinateur</div><div class="v">${CASE.examiner}</div></div>
      <div class="ok">✓ signé</div>
    </div>
    <div class="footer-cta"><button class="cta" data-toast="Rapport RPT-0417-003 généré et exporté">Générer et exporter</button></div>
  </div>`;
};

/* 09 — Appareil verrouillé */
screens.locked = () => `
  <div class="screen-inner">
    <div class="topbar"><button class="back" data-back="1">‹ Connexion</button><span></span></div>
    <div class="hd">
      <div class="hd-eyebrow warn">⚠ ACCÈS STANDARD IMPOSSIBLE</div>
      <div class="hd-title">Méthodes alternatives</div>
      <div class="hd-sub">Appareil verrouillé (code inconnu) ou écran cassé/tactile non fonctionnel. Sélectionnez une méthode selon le modèle et l'état du terminal.</div>
    </div>
    <div class="rows">
      ${LOCKED_METHODS.map((lm,i) => `
        <button class="lm" data-lm="${i}">
          <div class="lm-head"><span class="lm-name">${esc(lm.name)}</span><span class="lm-tag ${lm.level}">${lm.tag}</span></div>
          <div class="lm-desc">${esc(lm.desc)}</div>
          <div class="lm-meta"><span>Invasivité : ${lm.invasive}</span><span>Taux réussite : ${lm.success}</span></div>
        </button>`).join('')}
    </div>
    <div class="note-forensic">
      <div class="k">⚠ NOTE FORENSIQUE</div>
      <div class="v">Le chip-off et le JTAG sont destructifs ou semi-destructifs et modifient l'état physique de la pièce. Documenter l'autorisation légale et la chaîne de possession avant toute opération invasive.</div>
    </div>
    <div class="footer-cta"><button class="cta" data-toast="Méthode ISP planifiée — en attente d'autorisation">Lancer la méthode sélectionnée</button></div>
  </div>`;

/* ---- Données d'analyse (fictives, cohérentes avec les messages) ---- */
const ACTIVITY_BY_HOUR = [0,0,1,0,0,0,0,1,2,3,2,1,2,1,1,2,2,3,4,3,5,9,7,6]; // 24 h
const TOP_CONTACTS = [
  { name: 'Contact inconnu',     count: 23, flag: true  },
  { name: 'Marine Dubois',       count: 14, flag: false },
  { name: '+33 6 98 77 21 40',   count: 11, flag: true  },
  { name: 'J. Moreau',           count: 9,  flag: false },
  { name: 'Sophie L.',           count: 7,  flag: false },
];
const FACT_LINKS = [
  { theme: 'Rencontres & lieux', tone: 'accent', entities: ['Marine Dubois', 'J. Moreau', 'Sophie L.'],
    facts: ['« entrepôt à 22h »', '« rendez-vous vendredi »', '« rdv demain 10h »'] },
  { theme: 'Transferts financiers', tone: 'warn', entities: ['Contact inconnu', 'Signal'],
    facts: ['« transfert effectué, code 4471 »', 'mot-clé « virement »'] },
  { theme: 'Effacement de traces', tone: 'danger', entities: ['Telegram', 'Signal'],
    facts: ['« supprime cette conversation »', '« supprime après lecture »'] },
];

/* 10 — Analyse : fréquences d'activité & mise en relation des faits */
screens.analysis = () => {
  const maxH = Math.max(...ACTIVITY_BY_HOUR);
  const bars = ACTIVITY_BY_HOUR.map((v, h) => {
    const hi = v >= 5, eve = h >= 20;
    const col = hi ? 'var(--warn)' : eve ? 'var(--accent)' : '#2a3441';
    return `<div class="fbar" title="${h}h : ${v}"><div class="fbar-fill" style="height:${Math.max(4, Math.round(v / maxH * 100))}%; background:${col}"></div></div>`;
  }).join('');
  const maxC = Math.max(...TOP_CONTACTS.map(c => c.count));
  const contacts = TOP_CONTACTS.map(c => `
    <div class="cbar">
      <div class="cbar-top"><span class="cbar-name">${esc(c.name)}${c.flag ? ' <span class="tag del" style="padding:1px 5px">suspect</span>' : ''}</span><span class="cbar-n">${c.count}</span></div>
      <div class="cbar-track"><div class="cbar-fill" style="width:${Math.round(c.count / maxC * 100)}%; background:${c.flag ? 'var(--warn)' : 'var(--accent)'}"></div></div>
    </div>`).join('');
  const clusters = FACT_LINKS.map(cl => {
    const color = cl.tone === 'danger' ? 'var(--danger)' : cl.tone === 'warn' ? 'var(--warn)' : 'var(--accent)';
    return `
      <div class="cluster" style="border-color:${color}33">
        <div class="cluster-head"><span class="cluster-theme">${esc(cl.theme)}</span><span class="cluster-count" style="color:${color};border-color:${color}">${cl.facts.length} faits liés</span></div>
        <div class="link-graph">${linkGraph(cl.entities, color)}</div>
        <div class="cluster-facts">${cl.facts.map(f => `<div class="fact"><span class="fact-dot" style="background:${color}"></span>${esc(f)}</div>`).join('')}</div>
      </div>`;
  }).join('');
  return `
  <div class="screen-inner">
    <div class="hd">
      <div class="hd-eyebrow">${CASE.id}</div>
      <div class="hd-title">Analyse relationnelle</div>
      <div class="hd-sub">Corrélation de faits similaires et fréquences d'activité (démonstration).</div>
    </div>

    <div class="stat-grid">
      <div class="stat"><div class="n">28</div><div class="l">Éléments corrélés</div></div>
      <div class="stat"><div class="n" style="color:var(--warn)">3</div><div class="l">Regroupements</div></div>
    </div>

    <div class="section-label">FRÉQUENCE D'ACTIVITÉ · PAR HEURE</div>
    <div class="pad">
      <div class="card" style="padding:14px">
        <div class="fchart">${bars}</div>
        <div class="fchart-axis"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>23h</span></div>
        <div class="meta" style="margin-top:8px">Pic d'activité <b style="color:var(--warn)">21h–23h</b> — cohérent avec les rendez-vous nocturnes signalés.</div>
      </div>
    </div>

    <div class="section-label">CONTACTS LES PLUS ACTIFS</div>
    <div class="pad"><div class="card" style="padding:14px; display:flex; flex-direction:column; gap:12px">${contacts}</div></div>

    <div class="section-label">FAITS LIÉS · MISE EN RELATION</div>
    <div class="rows" style="padding-bottom:24px">${clusters}</div>
  </div>`;
};

// petit graphe nœud-lien : un nœud central relié à chaque entité
function linkGraph(entities, color) {
  const w = 300, h = 64, cx = 34, cy = 32;
  const n = entities.length;
  const nodes = entities.map((e, i) => {
    const x = 120;                              // colonne d'entités (libellés à droite)
    const y = n === 1 ? 32 : Math.round(12 + i * (40 / (n - 1)));
    return { e, x, y };
  });
  const lines = nodes.map(n => `<line x1="${cx}" y1="${cy}" x2="${n.x}" y2="${n.y}" stroke="${color}" stroke-opacity="0.5" stroke-width="1.2"/>`).join('');
  const dots = nodes.map(n => `<circle cx="${n.x}" cy="${n.y}" r="4" fill="${color}"/><text x="${n.x + 7}" y="${n.y + 3}" fill="#c3cad4" font-size="9" font-family="'IBM Plex Mono',monospace">${esc(n.e)}</text>`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}">${lines}<circle cx="${cx}" cy="${cy}" r="6" fill="${color}"/><text x="${cx - 30}" y="${cy - 10}" fill="#e8ebf0" font-size="9" font-family="'IBM Plex Mono',monospace">dossier</text>${dots}</svg>`;
}

/* --------------------- BOTTOM SHEET (filtres) ---------------------- */
function sheetHTML() {
  const seg = (id, label) => `<button class="seg-item ${state.filterStatus===id?'sel':''}" data-fstatus="${id}">${label}</button>`;
  const appChip = (name) => `<button class="app-chip ${state.filterApps[name]?'sel':''}" data-fapp="${esc(name)}">${name}</button>`;
  return `
    <div class="grip"></div>
    <div class="sheet-head"><b>Filtres avancés</b><button class="reset" data-freset="1">Réinitialiser</button></div>
    <div class="section-label" style="padding:0 0 8px;">STATUT</div>
    <div class="seg">${seg('tous','Tous')}${seg('actif','Actifs')}${seg('supprime','Supprimés')}</div>
    <div class="section-label" style="padding:0 0 8px;">PÉRIODE</div>
    <div class="date-row"><div class="date-box">01/01/2024</div><div class="date-box">17/04/2024</div></div>
    <div class="section-label" style="padding:0 0 8px;">APPLICATION</div>
    <div class="app-chips">${['SMS natif','WhatsApp','Telegram','Signal'].map(appChip).join('')}</div>
    <div class="section-label" style="padding:0 0 8px;">MOT-CLÉ</div>
    <div class="kw-box"><input id="sheet-kw" placeholder='ex : "virement", "code"…' value="${esc(state.keyword)}"></div>
    <button class="cta" data-fapply="1">Appliquer les filtres</button>`;
}

/* --------------------------- NAVIGATION ---------------------------- */
const MAIN_TABS = ['connexion', 'dashboard', 'messages', 'analysis', 'report'];
const vp = document.getElementById('viewport');

function render() {
  vp.innerHTML = `<section class="screen active" id="scr">${screens[state.screen]()}</section>`;
  // onglet actif
  const tabForScreen = { consent:'connexion', connexion:'connexion', extraction:'connexion', progression:'connexion',
                         dashboard:'dashboard', messages:'messages', detail:'messages',
                         analysis:'analysis', report:'report', locked:'connexion' };
  document.querySelectorAll('.tab').forEach(t =>
    t.classList.toggle('active', t.dataset.tab === tabForScreen[state.screen]));
  if (state.screen === 'progression') runProgress();
  const search = document.getElementById('msg-search');
  if (search) { search.addEventListener('input', e => { state.keyword = e.target.value; renderList(); }); }
}

// re-rendu léger de la seule liste de messages (garde le focus du champ)
function renderList() {
  const host = document.getElementById('msg-list');
  if (!host) return;
  const list = filteredMessages();
  host.innerHTML = list.length ? list.map(m => `
    <button class="msg" data-msg="${m.id}">
      <div class="msg-top"><span class="msg-contact">${esc(m.contact)}</span><span class="tag ${m.status==='SUPPRIMÉ'?'del':'act'}">${m.status}</span></div>
      <div class="msg-preview">${esc(m.preview)}</div>
      <div class="msg-time">${m.time} · ${m.app}</div>
    </button>`).join('') : '<div class="empty">Aucun message pour ce filtre.</div>';
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('sel', c.dataset.filter === state.statusFilter));
}

function go(screen, pushStack = true) {
  if (pushStack && screen !== state.screen) state.stack.push(state.screen);
  state.screen = screen;
  render();
  vp.scrollTop = 0;
}
function goTab(tab) { state.stack = []; go(tab, false); }
function back() { const prev = state.stack.pop() || 'connexion'; go(prev, false); }

/* --------------------------- PROGRESSION --------------------------- */
let progTimer = null, progPaused = false;
function runProgress() {
  progPaused = false;
  let pct = 0;
  const ring = document.getElementById('ring');
  const ringPct = document.getElementById('ring-pct');
  const eta = document.getElementById('prog-eta');
  const bytes = document.getElementById('prog-bytes');
  const steps = [...document.querySelectorAll('.step')];
  const term = document.getElementById('term');
  const logs = [
    '> ouverture de la partition userdata…',
    '> parsing contacts2.db… ok',
    '> parsing mmssms.db… ok',
    '> parsing call_log.db… ok',
    '> carving sqlite free-list blocks',
    '> found 14 deleted records',
    '> indexing media store…',
    '> computing SHA-256…',
  ];
  const setStep = (i, cls, label) => { if (steps[i]) { steps[i].className = `step ${cls}`; steps[i].querySelector('.st').textContent = label; } };
  clearInterval(progTimer);
  const pauseBtn = document.getElementById('prog-pause');
  if (pauseBtn) pauseBtn.onclick = () => {
    progPaused = !progPaused;
    pauseBtn.textContent = progPaused ? 'Reprendre' : 'Pause';
  };

  progTimer = setInterval(() => {
    if (progPaused || state.screen !== 'progression') return;
    pct = Math.min(100, pct + 1.4);
    const p = Math.round(pct);
    if (ring) ring.style.background = `conic-gradient(var(--accent) 0% ${p}%, #1a1f28 ${p}% 100%)`;
    if (ringPct) ringPct.textContent = p + '%';
    if (bytes) bytes.textContent = (128 * pct / 100).toFixed(1) + ' Go / 128 Go traités';
    if (eta) { const rem = Math.round(60 * (100 - pct) / 100); eta.textContent = '00:' + String(Math.floor(rem)).padStart(2,'0') + ':' + String(Math.round((rem%1)*60)).padStart(2,'0'); }
    // étapes
    const done = Math.floor(pct / 20);
    steps.forEach((_, i) => {
      if (i < done) setStep(i, 'done', '✓ TERMINÉ');
      else if (i === done && pct < 100) setStep(i, 'run', 'EN COURS…');
      else if (pct >= 100) setStep(i, 'done', '✓ TERMINÉ');
      else setStep(i, 'wait', 'EN ATTENTE');
    });
    // terminal
    if (term) {
      const shown = logs.slice(0, Math.min(logs.length, Math.ceil(pct / 13)));
      term.innerHTML = shown.map((l,i) => i === shown.length-1 ? `<div class="cur">${l}_</div>` : `<div>${l}</div>`).join('');
    }
    if (pct >= 100) {
      clearInterval(progTimer);
      const eb = document.getElementById('prog-eyebrow'); if (eb) eb.textContent = 'EXTRACTION TERMINÉE';
      const footer = document.querySelector('#scr .footer-cta');
      if (footer) footer.outerHTML = '<div class="footer-cta"><button class="cta" data-go="dashboard">Voir le tableau de bord</button></div>';
    }
  }, 90);
}

/* ----------------------------- SHEET ------------------------------- */
const backdrop = document.getElementById('sheet-backdrop');
let sheetEl = null;
function openSheet() {
  state.filterStatus = state.statusFilter;
  sheetEl = document.createElement('div');
  sheetEl.className = 'sheet';
  sheetEl.innerHTML = sheetHTML();
  document.getElementById('device').appendChild(sheetEl);
  backdrop.hidden = false;
  requestAnimationFrame(() => { backdrop.classList.add('show'); sheetEl.classList.add('show'); });
}
function closeSheet() {
  if (!sheetEl) return;
  backdrop.classList.remove('show');
  sheetEl.classList.remove('show');
  const el = sheetEl; sheetEl = null;
  setTimeout(() => { el.remove(); backdrop.hidden = true; }, 300);
}

/* ----------------------------- TOAST ------------------------------- */
let toastEl = null, toastTimer = null;
function toast(msg) {
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; document.getElementById('device').appendChild(toastEl); }
  toastEl.textContent = msg;
  requestAnimationFrame(() => toastEl.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1900);
}

/* -------------------------- ÉVÉNEMENTS ----------------------------- */
document.getElementById('tabbar').addEventListener('click', e => {
  const tab = e.target.closest('.tab'); if (tab) goTab(tab.dataset.tab);
});
backdrop.addEventListener('click', closeSheet);

document.getElementById('device').addEventListener('click', e => {
  const t = e.target;
  const closest = (sel) => t.closest(sel);

  const ackEl = closest('[data-ack]');          if (ackEl) { state.ack = !state.ack; return render(); }
  const goEl = closest('[data-go]');           if (goEl) { return go(goEl.dataset.go); }
  const backEl = closest('[data-back]');        if (backEl) { return back(); }
  const toastEl2 = closest('[data-toast]');     if (toastEl2) { return toast(toastEl2.dataset.toast); }

  const conn = closest('[data-conn]');          if (conn) { state.connMethod = conn.dataset.conn; return render(); }
  const type = closest('[data-type]');          if (type) { state.selectedType = type.dataset.type; return render(); }
  const mod = closest('[data-mod]');            if (mod) { const i = +mod.dataset.mod; state.modules[i] = !state.modules[i]; return render(); }
  const cat = closest('[data-cat]');            if (cat) { const c = CATEGORIES[+cat.dataset.cat]; if (c.target) go(c.target); else toast(`${c.label} — ${c.count} éléments`); return; }
  const filter = closest('[data-filter]');      if (filter) { state.statusFilter = filter.dataset.filter; return renderList(); }
  const msg = closest('[data-msg]');            if (msg) { state.detailMsg = +msg.dataset.msg; return go('detail'); }
  const sec = closest('[data-sec]');            if (sec) { const i = +sec.dataset.sec; state.reportSections[i] = !state.reportSections[i]; return render(); }
  const fmt = closest('[data-fmt]');            if (fmt) { state.reportFormat = fmt.dataset.fmt; return render(); }
  const lm = closest('[data-lm]');              if (lm) { document.querySelectorAll('.lm').forEach(x => x.style.borderColor = ''); lm.style.borderColor = 'var(--accent)'; return; }

  // sheet
  if (closest('[data-sheet="open"]')) return openSheet();
  const fstatus = closest('[data-fstatus]');    if (fstatus) { state.filterStatus = fstatus.dataset.fstatus; sheetEl.querySelectorAll('.seg-item').forEach(s => s.classList.toggle('sel', s.dataset.fstatus === state.filterStatus)); return; }
  const fapp = closest('[data-fapp]');          if (fapp) { const n = fapp.dataset.fapp; state.filterApps[n] = !state.filterApps[n]; fapp.classList.toggle('sel', state.filterApps[n]); return; }
  if (closest('[data-freset]')) { state.filterStatus = 'tous'; Object.keys(state.filterApps).forEach(k => state.filterApps[k] = k === 'SMS natif'); state.keyword=''; sheetEl.innerHTML = sheetHTML(); return; }
  if (closest('[data-fapply]')) {
    const kw = document.getElementById('sheet-kw');
    if (kw) state.keyword = kw.value;
    state.statusFilter = state.filterStatus;
    closeSheet();
    if (state.screen !== 'messages') go('messages'); else render();
    return;
  }
});

/* ------------------------- HORLOGE STATUS BAR ---------------------- */
function tickClock() {
  const el = document.getElementById('sb-time');
  if (el) { const d = new Date(); el.textContent = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0'); }
}
tickClock(); setInterval(tickClock, 30000);

/* --------------------------- DÉMARRAGE ----------------------------- */
render();
