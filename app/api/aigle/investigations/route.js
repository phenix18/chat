import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAigleRole, logAudit } from '@/lib/aigle/guard';

export const runtime = 'nodejs';

// Liste des enquêtes (dossiers) avec compteurs.
export async function GET() {
  const { user, error } = await requireAigleRole('lecteur');
  if (error) return error;
  const { rows } = await sql`
    SELECT i.id, i.code, i.nom, i.description, i.country_code, i.created_at,
      (SELECT count(*)::int FROM aigle_protagonists p WHERE p.investigation_id = i.id) AS protagonist_count,
      (SELECT count(*)::int FROM aigle_cdr c WHERE c.investigation_id = i.id) AS cdr_count,
      (SELECT count(*)::int FROM aigle_om o WHERE o.investigation_id = i.id) AS om_count
    FROM aigle_investigations i
    ORDER BY i.created_at DESC`;
  await logAudit(user, 'list_investigations');
  return NextResponse.json({ investigations: rows });
}

// Création d'une enquête (analyste+).
export async function POST(request) {
  const { user, error } = await requireAigleRole('analyste');
  if (error) return error;
  const body = await request.json().catch(() => null);
  const nom = body?.nom?.trim();
  if (!nom || nom.length < 2 || nom.length > 120) {
    return NextResponse.json({ error: 'Nom de dossier invalide (2 à 120 caractères).' }, { status: 400 });
  }
  const code = body?.code?.trim() || null;
  const description = body?.description?.trim() || null;
  const country = (body?.countryCode || '226').toString().replace(/[^\d]/g, '') || '226';
  const { rows } = await sql`
    INSERT INTO aigle_investigations (code, nom, description, country_code, created_by)
    VALUES (${code}, ${nom}, ${description}, ${country}, ${user.id})
    RETURNING id, code, nom, description, country_code, created_at`;
  await logAudit(user, 'create_investigation', { investigationId: rows[0].id, details: { nom } });
  return NextResponse.json({ investigation: rows[0] });
}
