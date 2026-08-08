import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAigleRole, logAudit } from '@/lib/aigle/guard';
import { normNum } from '@/lib/aigle/normalize';

export const runtime = 'nodejs';

// Association d'un numéro à un protagoniste (analyste+). Conserve original + normalisé.
export async function POST(request, { params }) {
  const { user, error } = await requireAigleRole('analyste');
  if (error) return error;
  const id = Number(params.id), pid = Number(params.pid);
  const inv = await sql`SELECT country_code FROM aigle_investigations WHERE id = ${id}`;
  if (!inv.rows.length) return NextResponse.json({ error: 'Enquête introuvable.' }, { status: 404 });
  const own = await sql`SELECT id FROM aigle_protagonists WHERE id = ${pid} AND investigation_id = ${id}`;
  if (!own.rows.length) return NextResponse.json({ error: 'Protagoniste introuvable.' }, { status: 404 });
  const body = await request.json().catch(() => null);
  const original = body?.numero?.trim();
  if (!original) return NextResponse.json({ error: 'Numéro requis.' }, { status: 400 });
  const normalise = normNum(original, inv.rows[0].country_code) || original;
  const exists = await sql`SELECT id FROM aigle_numbers WHERE protagonist_id = ${pid} AND numero_normalise = ${normalise}`;
  if (exists.rows.length) return NextResponse.json({ error: 'Numéro déjà associé.' }, { status: 409 });
  const { rows } = await sql`
    INSERT INTO aigle_numbers (protagonist_id, numero_original, numero_normalise)
    VALUES (${pid}, ${original}, ${normalise}) RETURNING id, numero_original AS original, numero_normalise AS normalise`;
  await logAudit(user, 'add_number', { investigationId: id, details: { pid, normalise } });
  return NextResponse.json({ numero: rows[0] });
}

// Retrait d'un numéro (analyste+). ?numberId=… ou ?normalise=…
export async function DELETE(request, { params }) {
  const { user, error } = await requireAigleRole('analyste');
  if (error) return error;
  const id = Number(params.id), pid = Number(params.pid);
  const own = await sql`SELECT id FROM aigle_protagonists WHERE id = ${pid} AND investigation_id = ${id}`;
  if (!own.rows.length) return NextResponse.json({ error: 'Protagoniste introuvable.' }, { status: 404 });
  const { searchParams } = new URL(request.url);
  const numberId = searchParams.get('numberId');
  const normalise = searchParams.get('normalise');
  const res = numberId
    ? await sql`DELETE FROM aigle_numbers WHERE id = ${Number(numberId)} AND protagonist_id = ${pid} RETURNING id`
    : await sql`DELETE FROM aigle_numbers WHERE numero_normalise = ${normalise} AND protagonist_id = ${pid} RETURNING id`;
  if (!res.rows.length) return NextResponse.json({ error: 'Numéro introuvable.' }, { status: 404 });
  await logAudit(user, 'remove_number', { investigationId: id, details: { pid } });
  return NextResponse.json({ ok: true });
}
