// Aigle — normalisation et parsing (module pur, réutilisable côté serveur).
// Aucune dépendance DOM : utilisable dans les routes API et en test Node.

export const ENGINE_VERSION = 'aigle-1.0.0';

export const CDR_ALIASES = {
  date: ['date', 'date_appel', 'jour', 'date_debut', 'date_heure', 'datetime'],
  heure: ['heure', 'heure_appel', 'time', 'heure_debut', 'hr'],
  appelant: ['appelant', 'numero_appelant', 'msisdn_appelant', 'a_number', 'caller', 'msisdn_a', 'numero_a', 'emetteur', 'calling'],
  appele: ['appele', 'numero_appele', 'msisdn_appele', 'b_number', 'callee', 'msisdn_b', 'numero_b', 'recepteur', 'called'],
  duree: ['duree', 'duration', 'duree_sec', 'duree_secondes', 'duree_appel', 'dur'],
  type: ['type', 'type_appel', 'call_type', 'nature', 'evt', 'event_type', 'sens'],
  imei: ['imei', 'imei_appelant', 'imei_a'],
  imsi: ['imsi', 'imsi_appelant', 'imsi_a'],
  cellule: ['cellule', 'cell_id', 'id_cellule', 'site', 'localisation_cellule', 'cellule_appelant', 'cgi', 'lac_ci'],
  mat: ['mat', 'mat_appelant', 'antenne'],
  localite: ['localite', 'localite_appelant', 'ville', 'zone', 'locality'],
  lat: ['lat', 'latitude', 'lat_appelant'],
  lon: ['lon', 'long', 'longitude', 'lon_appelant', 'lng'],
  operateur: ['operateur', 'operator', 'reseau'],
};

export const OM_ALIASES = {
  date: ['date', 'date_transaction', 'jour', 'date_heure', 'datetime'],
  heure: ['heure', 'heure_transaction', 'time', 'hr'],
  expediteur: ['expediteur', 'sender', 'numero_expediteur', 'msisdn_emetteur', 'emetteur', 'numero_emetteur', 'from', 'source', 'payeur'],
  destinataire: ['destinataire', 'receiver', 'numero_destinataire', 'msisdn_beneficiaire', 'beneficiaire', 'numero_beneficiaire', 'to', 'dest'],
  montant: ['montant', 'amount', 'montant_fcfa', 'montant_xof', 'valeur', 'value'],
  frais: ['frais', 'fee', 'fees', 'commission', 'comm', 'taxe', 'tax'],
  type: ['type', 'type_transaction', 'transaction_type', 'nature', 'code', 'service', 'operation'],
  canal: ['canal', 'channel', 'mode'],
  agent: ['agent', 'id_agent', 'point_vente', 'code_agent', 'marchand', 'merchant'],
  solde: ['solde', 'balance', 'solde_apres', 'solde_apr', 'new_balance'],
  reference: ['reference', 'ref', 'id_transaction', 'transaction_id', 'txn_id', 'trans_id'],
  statut: ['statut', 'status', 'etat'],
};

export function normalizeHeader(h) {
  return String(h).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

// Normalise un MSISDN (Burkina Faso par défaut) sans détruire l'original.
export function normNum(raw, countryCode = '226') {
  if (raw == null) return '';
  const s = String(raw).trim();
  if (!s) return '';
  const hasPlus = s.startsWith('+');
  let digits = s.replace(/[^\d]/g, '');
  if (!digits) return '';
  const cc = countryCode || '226';
  if (digits.startsWith('00' + cc)) digits = digits.slice(2);
  if (digits.length > 8 && digits.startsWith(cc) && (hasPlus || digits.length >= cc.length + 8)) digits = digits.slice(cc.length);
  if (digits.length === 9 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length > 8 && digits.length <= 11) digits = digits.slice(-8);
  return digits;
}

// Analyse une date + heure -> objet Date (ou null). Formats FR et ISO.
export function parseDateTime(dateStr, timeStr) {
  if (!dateStr) return null;
  let d = String(dateStr).trim();
  let tPart = '';
  const dtm = d.match(/^(.*?)[ T](\d{1,2}:\d{2}(?::\d{2})?)$/);
  if (dtm) { d = dtm[1].trim(); tPart = dtm[2]; }
  let iso = null;
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(d)) {
    const [y, m, dd] = d.split('-'); iso = `${y}-${m.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  } else {
    const m = d.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
    if (m) { let [, dd, mm, yy] = m; if (yy.length === 2) yy = '20' + yy; iso = `${yy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`; }
  }
  if (!iso) return null;
  let t = (timeStr || tPart || '00:00').toString().trim();
  if (/^\d{1,2}:\d{2}$/.test(t)) t = t + ':00';
  if (!/^\d{1,2}:\d{2}:\d{2}$/.test(t)) t = '00:00:00';
  if (t.length === 7) t = '0' + t;
  const dt = new Date(`${iso}T${t}Z`);
  return isNaN(dt.getTime()) ? null : dt;
}

// Parseur CSV : détection du délimiteur, gestion des guillemets.
export function parseCSV(text) {
  text = String(text).replace(/^﻿/, '');
  const firstLine = (text.split(/\r\n|\n|\r/).find((l) => l.trim().length)) || '';
  const counts = { ';': (firstLine.match(/;/g) || []).length, ',': (firstLine.match(/,/g) || []).length, '\t': (firstLine.match(/\t/g) || []).length };
  const delim = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const rows = [];
  let field = '', row = [], inQ = false;
  const pushField = () => { row.push(field); field = ''; };
  const pushRow = () => { rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === delim) pushField();
      else if (ch === '\n') { pushField(); pushRow(); }
      else if (ch === '\r') { /* skip */ }
      else field += ch;
    }
  }
  if (field.length || row.length) { pushField(); pushRow(); }
  const nonEmpty = rows.filter((r) => r.some((c) => String(c).trim().length));
  if (!nonEmpty.length) return [];
  const headers = nonEmpty[0].map((h) => normalizeHeader(h));
  return nonEmpty.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = (cols[i] !== undefined ? String(cols[i]) : '').trim(); });
    return obj;
  });
}

function mapAliases(raw, aliases) {
  const keys = Object.keys(raw);
  const out = {};
  for (const canon in aliases) {
    const found = aliases[canon].find((a) => keys.includes(a));
    out[canon] = found ? raw[found] : '';
  }
  return out;
}

// Transforme une ligne CSV brute en enregistrement CDR normalisé prêt pour l'insert.
export function mapCdrRow(raw, countryCode = '226') {
  const m = mapAliases(raw, CDR_ALIASES);
  const dt = parseDateTime(m.date, m.heure);
  const lat = parseFloat(m.lat), lon = parseFloat(m.lon);
  const dur = parseInt(m.duree, 10);
  return {
    source_file: '', date: m.date, heure: m.heure, event_ts: dt ? dt.toISOString() : null,
    caller_original: m.appelant, caller_normalized: normNum(m.appelant, countryCode),
    called_original: m.appele, called_normalized: normNum(m.appele, countryCode),
    duration: Number.isFinite(dur) ? dur : null, type: m.type || null,
    imei: m.imei || null, imsi: m.imsi || null, cell_id: m.cellule || null, mat: m.mat || null,
    locality: m.localite || null, latitude: Number.isFinite(lat) ? lat : null, longitude: Number.isFinite(lon) ? lon : null,
    operator: m.operateur || null,
  };
}

// Transforme une ligne CSV brute en transaction Orange Money normalisée.
export function mapOmRow(raw, countryCode = '226') {
  const m = mapAliases(raw, OM_ALIASES);
  const dt = parseDateTime(m.date, m.heure);
  const amount = parseFloat(String(m.montant).replace(/\s/g, '').replace(',', '.'));
  const fees = parseFloat(String(m.frais).replace(/\s/g, '').replace(',', '.'));
  const balance = parseFloat(String(m.solde).replace(/\s/g, '').replace(',', '.'));
  return {
    source_file: '', date: m.date, heure: m.heure, event_ts: dt ? dt.toISOString() : null,
    sender_original: m.expediteur, sender_normalized: normNum(m.expediteur, countryCode),
    receiver_original: m.destinataire, receiver_normalized: normNum(m.destinataire, countryCode),
    amount: Number.isFinite(amount) ? amount : null, fees: Number.isFinite(fees) ? fees : null,
    type: m.type || null, channel: m.canal || null, agent: m.agent || null,
    balance: Number.isFinite(balance) ? balance : null, reference: m.reference || null, status: m.statut || null,
  };
}
