// Aigle — moteur d'analyse (fonctions pures, côté serveur).
// Opère sur des lignes normalisées issues de la base :
//   cdr : { caller_normalized, called_normalized, duration, event_ts, type, imei, imsi, cell_id, mat, locality, latitude, longitude }
//   om  : { sender_normalized, receiver_normalized, amount, event_ts, type }

const ts = (r) => (r.event_ts ? new Date(r.event_ts).getTime() : null);
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

export function numbersList(cdr, om) {
  const map = new Map();
  const bump = (n) => { if (!n) return; map.set(n, (map.get(n) || 0) + 1); };
  cdr.forEach((r) => { bump(r.caller_normalized); bump(r.called_normalized); });
  om.forEach((r) => { bump(r.sender_normalized); bump(r.receiver_normalized); });
  return Array.from(map.entries()).map(([number, count]) => ({ number, count })).sort((a, b) => b.count - a.count);
}

export function statsForNumbers(cdr, om, numbers) {
  if (!numbers || !numbers.length) return null;
  const inSet = (n) => !!n && numbers.includes(n);
  const c = cdr.filter((r) => inSet(r.caller_normalized) || inSet(r.called_normalized));
  const o = om.filter((r) => inSet(r.sender_normalized) || inSet(r.receiver_normalized));
  let totalDuree = 0, emis = 0, recus = 0;
  const contactMap = new Map();
  const activeDays = new Set();
  c.forEach((r) => {
    const dur = num(r.duration); totalDuree += dur;
    const t = ts(r); if (t) activeDays.add(new Date(t).toISOString().slice(0, 10));
    const aIn = inSet(r.caller_normalized), bIn = inSet(r.called_normalized);
    if (aIn) emis++; if (bIn) recus++;
    let other = null, dir = '';
    if (aIn && !bIn) { other = r.called_normalized; dir = 'out'; } else if (bIn && !aIn) { other = r.caller_normalized; dir = 'in'; }
    if (other) { const e = contactMap.get(other) || { number: other, count: 0, duree: 0, in: 0, out: 0 }; e.count++; e.duree += dur; e[dir]++; contactMap.set(other, e); }
  });
  const maxCount = Math.max(1, ...Array.from(contactMap.values()).map((x) => x.count));
  const contacts = Array.from(contactMap.values()).map((x) => {
    const recip = x.in && x.out ? Math.min(x.in, x.out) / Math.max(x.in, x.out) : 0;
    const strength = Math.round((0.6 * (x.count / maxCount) + 0.4 * recip) * 100);
    const sens = x.in && x.out ? 'Bidirectionnelle' : x.out ? 'Pivot->Corresp.' : 'Corresp.->Pivot';
    return { ...x, reciprocite: Math.round(recip * 100), strength, sens };
  }).sort((a, b) => b.count - a.count);
  const fluxMap = new Map();
  let totalEnvoye = 0, totalRecu = 0;
  o.forEach((r) => {
    const montant = num(r.amount);
    const aIn = inSet(r.sender_normalized), bIn = inSet(r.receiver_normalized);
    if (aIn) totalEnvoye += montant; if (bIn) totalRecu += montant;
    let other = null;
    if (aIn && !bIn) other = r.receiver_normalized; else if (bIn && !aIn) other = r.sender_normalized;
    if (other) { const f = fluxMap.get(other) || { number: other, envoye: 0, recu: 0, count: 0 }; f.count++; if (aIn) f.envoye += montant; else f.recu += montant; fluxMap.set(other, f); }
  });
  const flux = Array.from(fluxMap.values()).sort((a, b) => (b.envoye + b.recu) - (a.envoye + a.recu));
  const dts = [...c, ...o].map(ts).filter(Boolean).sort((a, b) => a - b);
  return {
    totalAppels: c.length, totalDuree, dureeMoyenne: c.length ? Math.round(totalDuree / c.length) : 0,
    emis, recus, contactsUniques: contactMap.size, joursActifs: activeDays.size,
    reciprociteGlobale: emis + recus ? Math.round(Math.min(emis, recus) / Math.max(1, Math.max(emis, recus)) * 100) : 0,
    totalEnvoye, totalRecu, nbTx: o.length,
    contacts: contacts.slice(0, 50), flux: flux.slice(0, 50),
    periodeDebut: dts[0] ? new Date(dts[0]).toISOString() : null,
    periodeFin: dts.length ? new Date(dts[dts.length - 1]).toISOString() : null,
  };
}

export function timeline(cdr, om, numbers, limit = 500) {
  const scoped = numbers && numbers.length;
  const c = cdr.filter((r) => !scoped || numbers.includes(r.caller_normalized) || numbers.includes(r.called_normalized));
  const o = om.filter((r) => !scoped || numbers.includes(r.sender_normalized) || numbers.includes(r.receiver_normalized));
  const events = [];
  c.forEach((r) => events.push({ ts: ts(r), kind: (r.type || '').toLowerCase().includes('sms') ? 'SMS' : 'Appel', from: r.caller_normalized, to: r.called_normalized, detail: r.duration != null ? `${r.duration}s` : '' }));
  o.forEach((r) => events.push({ ts: ts(r), kind: 'Transaction OM', from: r.sender_normalized, to: r.receiver_normalized, detail: r.amount != null ? `${r.amount}` : '' }));
  events.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  return events.slice(0, limit);
}

export function network(cdr, om, numbers) {
  if (!numbers || !numbers.length) return { nodes: [], edges: [] };
  const inSet = (n) => !!n && numbers.includes(n);
  const weight = new Map();
  cdr.forEach((r) => { if (inSet(r.caller_normalized) || inSet(r.called_normalized)) { const other = inSet(r.caller_normalized) ? r.called_normalized : r.caller_normalized; if (other && !inSet(other)) weight.set(other, (weight.get(other) || 0) + 1); } });
  om.forEach((r) => { if (inSet(r.sender_normalized) || inSet(r.receiver_normalized)) { const other = inSet(r.sender_normalized) ? r.receiver_normalized : r.sender_normalized; if (other && !inSet(other)) weight.set(other, (weight.get(other) || 0) + 1); } });
  const top = Array.from(weight.entries()).sort((a, b) => b[1] - a[1]).slice(0, 25);
  const pivotId = numbers[0];
  const nodes = [{ id: pivotId, type: 'pivot', weight: top.reduce((s, [, w]) => s + w, 0) }].concat(top.map(([id, w]) => ({ id, type: 'contact', weight: w })));
  const edges = top.map(([id, w]) => ({ source: pivotId, target: id, count: w }));
  return { nodes, edges };
}

export function locations(cdr, numbers) {
  const scoped = numbers && numbers.length;
  const rows = cdr.filter((r) => r.latitude != null && r.longitude != null && (!scoped || numbers.includes(r.caller_normalized) || numbers.includes(r.called_normalized)));
  const freq = new Map();
  rows.forEach((r) => { const key = r.locality || r.cell_id || `${r.latitude},${r.longitude}`; const e = freq.get(key) || { key, count: 0, lat: r.latitude, lon: r.longitude, cell_id: r.cell_id, mat: r.mat }; e.count++; freq.set(key, e); });
  return Array.from(freq.values()).sort((a, b) => b.count - a.count);
}

export function devices(cdr) {
  const map = new Map();
  const imeiOwners = new Map();
  cdr.forEach((r) => {
    if (!r.caller_normalized) return;
    const e = map.get(r.caller_normalized) || { number: r.caller_normalized, imeis: new Set(), imsis: new Set(), cells: new Set() };
    if (r.imei) e.imeis.add(r.imei);
    if (r.imsi) e.imsis.add(r.imsi);
    if (r.cell_id) e.cells.add(r.cell_id);
    map.set(r.caller_normalized, e);
    if (r.imei) { const s = imeiOwners.get(r.imei) || new Set(); s.add(r.caller_normalized); imeiOwners.set(r.imei, s); }
  });
  return Array.from(map.values()).filter((e) => e.imeis.size || e.imsis.size).map((e) => {
    const shared = Array.from(e.imeis).some((im) => (imeiOwners.get(im) || new Set()).size > 1);
    const flag = e.imeis.size > 1 ? 'Changement de terminal' : shared ? 'IMEI partage' : 'Stable';
    return { number: e.number, imeiCount: e.imeis.size, imsiCount: e.imsis.size, cellCount: e.cells.size, imeis: Array.from(e.imeis), imsis: Array.from(e.imsis), flag };
  }).sort((a, b) => b.imeiCount - a.imeiCount);
}

export function moneyFlow(om) {
  const acc = (n) => ({ number: n, envoye: 0, recu: 0, count: 0, nbDest: new Set(), nbSrc: new Set(), sends: [], recvs: [] });
  const map = new Map();
  om.forEach((r) => {
    const montant = num(r.amount); const t = ts(r);
    if (r.sender_normalized) { const e = map.get(r.sender_normalized) || acc(r.sender_normalized); e.envoye += montant; e.count++; e.nbDest.add(r.receiver_normalized); e.sends.push({ t: t || 0, m: montant }); map.set(r.sender_normalized, e); }
    if (r.receiver_normalized) { const e = map.get(r.receiver_normalized) || acc(r.receiver_normalized); e.recu += montant; e.count++; e.nbSrc.add(r.sender_normalized); e.recvs.push({ t: t || 0, m: montant }); map.set(r.receiver_normalized, e); }
  });
  return Array.from(map.values()).map((e) => {
    const net = e.recu - e.envoye;
    let rapid = 0; e.recvs.forEach((rc) => { if (e.sends.some((sd) => sd.t > rc.t && sd.t - rc.t < 3600e3)) rapid++; });
    const turnover = e.recu ? Math.min(e.envoye, e.recu) / Math.max(e.envoye, e.recu) : 0;
    const nbDest = new Set([...e.nbDest].filter(Boolean)).size, nbSrc = new Set([...e.nbSrc].filter(Boolean)).size;
    const relay = e.recu > 0 && e.envoye > 0 && rapid >= 2 && nbDest + nbSrc >= 4 && turnover > 0.4;
    return { number: e.number, envoye: e.envoye, recu: e.recu, net, count: e.count, nbDest, nbSrc, rapid, relay };
  }).sort((a, b) => (b.envoye + b.recu) - (a.envoye + a.recu));
}

export function temporal(cdr, om, numbers) {
  const scoped = numbers && numbers.length;
  const c = cdr.filter((r) => !scoped || numbers.includes(r.caller_normalized) || numbers.includes(r.called_normalized));
  const o = om.filter((r) => !scoped || numbers.includes(r.sender_normalized) || numbers.includes(r.receiver_normalized));
  const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
  const slices = [0, 0, 0, 0, 0, 0];
  const dayGeo = {}, nightGeo = {};
  const add = (r, isCdr) => { const t = ts(r); if (t == null) return; const d = new Date(t); const day = (d.getUTCDay() + 6) % 7, h = d.getUTCHours(); grid[day][h]++; slices[Math.floor(h / 4)]++; if (isCdr && r.locality) { const wd = d.getUTCDay(); if (h >= 0 && h < 4) nightGeo[r.locality] = (nightGeo[r.locality] || 0) + 1; if (wd >= 1 && wd <= 5 && h >= 9 && h < 12) dayGeo[r.locality] = (dayGeo[r.locality] || 0) + 1; } };
  c.forEach((r) => add(r, true)); o.forEach((r) => add(r, false));
  let max = 0; grid.forEach((row) => row.forEach((v) => { if (v > max) max = v; }));
  const topZone = (g) => { const e = Object.entries(g).sort((a, b) => b[1] - a[1])[0]; return e ? { zone: e[0], count: e[1] } : null; };
  return { grid, max, slices, zoneNuit: topZone(nightGeo), zoneJour: topZone(dayGeo) };
}

export function anomalies(cdr, om) {
  const list = [];
  const nightMap = new Map();
  cdr.forEach((r) => { const t = ts(r); if (t == null) return; const h = new Date(t).getUTCHours(); if (h >= 0 && h < 4 && r.caller_normalized) nightMap.set(r.caller_normalized, (nightMap.get(r.caller_normalized) || 0) + 1); });
  nightMap.forEach((count, number) => { if (count >= 3) list.push({ type: 'Temporel', title: "Concentration d'appels nocturnes (00h-04h)", number, detail: `${count} appel(s) emis sur ce creneau`, severity: 'a-verifier', pts: 5 }); });
  let round = 0; om.forEach((r) => { const m = num(r.amount); if (m >= 50000 && m % 10000 === 0) round++; });
  if (round > 0) list.push({ type: 'Financier', title: 'Montants ronds repetes', number: null, detail: `${round} transaction(s) >= 50 000, multiple de 10 000`, severity: 'informatif', pts: 0 });
  const byNumber = new Map();
  om.forEach((r) => { const t = ts(r); if (t == null) return; [r.sender_normalized, r.receiver_normalized].filter(Boolean).forEach((n) => { const arr = byNumber.get(n) || []; arr.push(t); byNumber.set(n, arr); }); });
  byNumber.forEach((tsList, number) => { tsList.sort((a, b) => a - b); let rapid = 0; for (let i = 1; i < tsList.length; i++) if ((tsList[i] - tsList[i - 1]) / 1000 < 120) rapid++; if (rapid >= 2) list.push({ type: 'Financier', title: 'Transactions rapprochees', number, detail: `${rapid} enchainement(s) < 2 min`, severity: 'a-verifier', pts: 20 }); });
  moneyFlow(om).filter((m) => m.relay).forEach((m) => list.push({ type: 'Financier', title: 'Profil compatible avec un compte relais', number: m.number, detail: `Recu ${m.recu}, renvoye ${m.envoye}, ${m.rapid} retransfert(s) < 1h`, severity: 'a-approfondir', pts: 20 }));
  devices(cdr).filter((d) => d.imeiCount > 1).forEach((d) => list.push({ type: 'Terminal', title: 'Changement de terminal (IMEI multiples)', number: d.number, detail: `${d.imeiCount} IMEI distincts`, severity: 'a-verifier', pts: 10 }));
  return list;
}

export function scores(cdr, om) {
  const map = new Map();
  anomalies(cdr, om).forEach((a) => { if (a.number) { const s = map.get(a.number) || { number: a.number, score: 0, reasons: [] }; s.score += a.pts; if (a.pts) s.reasons.push(a.title); map.set(a.number, s); } });
  moneyFlow(om).forEach((m) => { if (m.nbDest + m.nbSrc >= 8) { const s = map.get(m.number) || { number: m.number, score: 0, reasons: [] }; s.score += 10; s.reasons.push('Nombreux correspondants'); map.set(m.number, s); } });
  const band = (v) => v <= 20 ? 'Faible' : v <= 40 ? 'A surveiller' : v <= 60 ? 'Atypique' : v <= 80 ? 'Fortement atypique' : 'Priorite';
  return Array.from(map.values()).map((s) => { const v = Math.min(100, s.score); return { number: s.number, score: v, band: band(v), reasons: [...new Set(s.reasons)] }; }).filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
}

export function dataQuality(cdr, om) {
  const q = {};
  if (cdr.length) {
    const dup = new Set(); let duplicates = 0;
    cdr.forEach((r) => { const k = [r.event_ts, r.caller_normalized, r.called_normalized, r.duration].join('|'); if (dup.has(k)) duplicates++; else dup.add(k); });
    q.cdr = { total: cdr.length, sansDate: cdr.filter((r) => !r.event_ts).length, sansAppelant: cdr.filter((r) => !r.caller_normalized).length, sansAppele: cdr.filter((r) => !r.called_normalized).length, avecImei: cdr.filter((r) => r.imei).length, avecGeo: cdr.filter((r) => r.latitude != null && r.longitude != null).length, doublons: duplicates };
  }
  if (om.length) {
    const dup = new Set(); let duplicates = 0;
    om.forEach((r) => { const k = [r.event_ts, r.sender_normalized, r.receiver_normalized, r.amount].join('|'); if (dup.has(k)) duplicates++; else dup.add(k); });
    q.om = { total: om.length, sansDate: om.filter((r) => !r.event_ts).length, sansExpediteur: om.filter((r) => !r.sender_normalized).length, sansDestinataire: om.filter((r) => !r.receiver_normalized).length, sansMontant: om.filter((r) => r.amount == null || r.amount === 0).length, doublons: duplicates };
  }
  return q;
}
