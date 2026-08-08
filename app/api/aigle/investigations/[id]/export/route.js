import { NextResponse } from 'next/server';
import { requireAigleRole, logAudit, ENGINE_VERSION } from '@/lib/aigle/guard';
import { loadInvestigation, resolvePivot } from '@/lib/aigle/store';
import * as engine from '@/lib/aigle/analysis';

export const runtime = 'nodejs';

function toCSV(rows, cols) {
  const esc = (v) => { v = v == null ? '' : String(v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return [cols.map((c) => c.h).join(';')].concat(rows.map((r) => cols.map((c) => esc(typeof c.f === 'function' ? c.f(r) : r[c.f])).join(';'))).join('\n');
}

// Export d'analyse (analyste+ : contrôle des exports).
// ?format=json|csv&dataset=money|scores|anomalies&pivot=…
export async function GET(request, { params }) {
  const { user, error } = await requireAigleRole('analyste');
  if (error) return error;
  const id = Number(params.id);
  const data = await loadInvestigation(id);
  if (!data) return NextResponse.json({ error: 'Enquête introuvable.' }, { status: 404 });
  const { cdr, om, investigation } = data;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get('format') || 'json';
  const { numbers, label } = await resolvePivot(id, searchParams.get('pivot') || '');

  await logAudit(user, `export:${format}`, { investigationId: id, pivot: label || null });

  if (format === 'csv') {
    const dataset = searchParams.get('dataset') || 'money';
    let csv, name;
    if (dataset === 'scores') {
      csv = toCSV(engine.scores(cdr, om), [{ h: 'numero', f: 'number' }, { h: 'score', f: 'score' }, { h: 'bande', f: 'band' }, { h: 'motifs', f: (r) => r.reasons.join(' | ') }]);
      name = 'scores';
    } else if (dataset === 'anomalies') {
      csv = toCSV(engine.anomalies(cdr, om), [{ h: 'type', f: 'type' }, { h: 'titre', f: 'title' }, { h: 'numero', f: 'number' }, { h: 'detail', f: 'detail' }, { h: 'severite', f: 'severity' }]);
      name = 'anomalies';
    } else {
      csv = toCSV(engine.moneyFlow(om), [{ h: 'numero', f: 'number' }, { h: 'envoye', f: 'envoye' }, { h: 'recu', f: 'recu' }, { h: 'net', f: 'net' }, { h: 'nb_tx', f: 'count' }, { h: 'nb_dest', f: 'nbDest' }, { h: 'nb_src', f: 'nbSrc' }, { h: 'relais', f: (r) => (r.relay ? 'OUI' : '') }]);
      name = 'flux_om';
    }
    return new NextResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aigle_${name}_${id}.csv"` } });
  }

  const payload = {
    outil: 'Aigle', engine: ENGINE_VERSION, genere_le: new Date().toISOString(),
    enquete: { id: investigation.id, nom: investigation.nom, code: investigation.code },
    pivot: { numbers, label, statistiques: numbers.length ? engine.statsForNumbers(cdr, om, numbers) : null },
    network: numbers.length ? engine.network(cdr, om, numbers) : { nodes: [], edges: [] },
    qualite: engine.dataQuality(cdr, om),
    anomalies: engine.anomalies(cdr, om),
    scores: engine.scores(cdr, om),
  };
  return new NextResponse(JSON.stringify(payload, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="aigle_export_${id}.json"` } });
}
