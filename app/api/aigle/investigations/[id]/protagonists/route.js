import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAigleRole, logAudit } from '@/lib/aigle/guard';

export const runtime = 'nodejs';

// Ajout d'un protagoniste à une enquête (analyste+).
export async function POST(request, { params }) {
  const { user, error } = await requireAigleRole('analyste');
  if (error) return error;
  const id = Number(params.id);
  const inv = await sql`SELECT id FROM aigle_investigations WHERE id = ${id}`;
  if (!inv.rows.length) return NextResponse.json({ error: 'Enquête introuvable.' }, { status: 404 });
  const body = await request.json().catch(() => null);
  const nom = body?.nom?.trim();
  if (!nom) return NextResponse.json({ error: 'Nom du protagoniste requis.' }, { status: 400 });
  const role = body?.role?.trim() || 'Non précisé';
  const { rows } = await sql`
    INSERT INTO aigle_protagonists (investigation_id, nom, role)
    VALUES (${id}, ${nom}, ${role}) RETURNING id, nom, role`;
  await logAudit(user, 'add_protagonist', { investigationId: id, details: { nom } });
  return NextResponse.json({ protagonist: { ...rows[0], numeros: [] } });
}
