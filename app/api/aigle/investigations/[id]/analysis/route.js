import { NextResponse } from 'next/server';
import { requireAigleRole, logAudit } from '@/lib/aigle/guard';
import { loadInvestigation, resolvePivot } from '@/lib/aigle/store';
import * as engine from '@/lib/aigle/analysis';

export const runtime = 'nodejs';

// Analyse d'une enquête. ?view=…&pivot=… (numéro brut ou protagonist:<id>).
// Vues : statistics, timeline, network, locations, devices, money,
//        temporal, anomalies, scores, quality, numbers.
export async function GET(request, { params }) {
  const { user, error } = await requireAigleRole('lecteur');
  if (error) return error;
  const id = Number(params.id);
  const { searchParams } = new URL(request.url);
  const view = searchParams.get('view') || 'statistics';
  const pivotParam = searchParams.get('pivot') || '';

  const data = await loadInvestigation(id);
  if (!data) return NextResponse.json({ error: 'Enquête introuvable.' }, { status: 404 });
  const { cdr, om } = data;
  const { numbers, label } = await resolvePivot(id, pivotParam);

  let result;
  switch (view) {
    case 'numbers': result = engine.numbersList(cdr, om); break;
    case 'statistics': result = engine.statsForNumbers(cdr, om, numbers); break;
    case 'timeline': result = engine.timeline(cdr, om, numbers); break;
    case 'network': result = engine.network(cdr, om, numbers); break;
    case 'locations': result = engine.locations(cdr, numbers); break;
    case 'devices': result = engine.devices(cdr); break;
    case 'money': result = engine.moneyFlow(om); break;
    case 'temporal': result = engine.temporal(cdr, om, numbers); break;
    case 'anomalies': result = engine.anomalies(cdr, om); break;
    case 'scores': result = engine.scores(cdr, om); break;
    case 'quality': result = engine.dataQuality(cdr, om); break;
    default: return NextResponse.json({ error: `Vue inconnue : ${view}` }, { status: 400 });
  }

  await logAudit(user, `analysis:${view}`, { investigationId: id, pivot: label || null });
  return NextResponse.json({ view, pivot: { numbers, label }, result });
}
