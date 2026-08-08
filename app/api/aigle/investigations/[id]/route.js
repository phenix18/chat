import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAigleRole, logAudit } from '@/lib/aigle/guard';

export const runtime = 'nodejs';

// Détail d'une enquête : protagonistes, numéros, qualité de données.
export async function GET(request, { params }) {
  const { user, error } = await requireAigleRole('lecteur');
  if (error) return error;
  const id = Number(params.id);
  const inv = await sql`SELECT id, code, nom, description, country_code, created_at FROM aigle_investigations WHERE id = ${id}`;
  if (!inv.rows.length) return NextResponse.json({ error: 'Enquête introuvable.' }, { status: 404 });
  const prot = await sql`
    SELECT p.id, p.nom, p.role,
      COALESCE(json_agg(json_build_object('id', n.id, 'original', n.numero_original, 'normalise', n.numero_normalise))
               FILTER (WHERE n.id IS NOT NULL), '[]') AS numeros
    FROM aigle_protagonists p
    LEFT JOIN aigle_numbers n ON n.protagonist_id = p.id
    WHERE p.investigation_id = ${id}
    GROUP BY p.id ORDER BY p.created_at ASC`;
  const counts = await sql`
    SELECT
      (SELECT count(*)::int FROM aigle_cdr WHERE investigation_id = ${id}) AS cdr_count,
      (SELECT count(*)::int FROM aigle_om WHERE investigation_id = ${id}) AS om_count`;
  await logAudit(user, 'open_investigation', { investigationId: id });
  return NextResponse.json({ investigation: inv.rows[0], protagonists: prot.rows, ...counts.rows[0] });
}

// Suppression d'une enquête et de toutes ses données (analyste+).
export async function DELETE(request, { params }) {
  const { user, error } = await requireAigleRole('analyste');
  if (error) return error;
  const id = Number(params.id);
  const res = await sql`DELETE FROM aigle_investigations WHERE id = ${id} RETURNING id`;
  if (!res.rows.length) return NextResponse.json({ error: 'Enquête introuvable.' }, { status: 404 });
  await logAudit(user, 'delete_investigation', { investigationId: id });
  return NextResponse.json({ ok: true });
}
