import { NextResponse } from 'next/server';
import { requireAigleRole, logAudit } from '@/lib/aigle/guard';
import { loadInvestigation, resolvePivot } from '@/lib/aigle/store';
import { statsForNumbers, network, timeline } from '@/lib/aigle/analysis';

export const runtime = 'nodejs';

// Fiche pivot complète : statistiques, relations (contacts + flux), réseau, extrait de timeline.
// /pivot/:number  (number = numéro brut ou protagonist:<id>)
export async function GET(request, { params }) {
  const { user, error } = await requireAigleRole('lecteur');
  if (error) return error;
  const id = Number(params.id);
  const data = await loadInvestigation(id);
  if (!data) return NextResponse.json({ error: 'Enquête introuvable.' }, { status: 404 });
  const { cdr, om } = data;
  const { numbers, label } = await resolvePivot(id, decodeURIComponent(params.number));
  if (!numbers.length) return NextResponse.json({ error: 'Pivot sans numéro exploitable.' }, { status: 400 });

  const stats = statsForNumbers(cdr, om, numbers);
  await logAudit(user, 'pivot', { investigationId: id, pivot: label });
  return NextResponse.json({
    pivot: { numbers, label },
    statistics: stats,
    relations: { contacts: stats.contacts, flux: stats.flux },
    network: network(cdr, om, numbers),
    timeline: timeline(cdr, om, numbers, 100),
  });
}
