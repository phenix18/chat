import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAigleRole, logAudit } from '@/lib/aigle/guard';

export const runtime = 'nodejs';

// Suppression d'un protagoniste (analyste+).
export async function DELETE(request, { params }) {
  const { user, error } = await requireAigleRole('analyste');
  if (error) return error;
  const id = Number(params.id), pid = Number(params.pid);
  const res = await sql`DELETE FROM aigle_protagonists WHERE id = ${pid} AND investigation_id = ${id} RETURNING id`;
  if (!res.rows.length) return NextResponse.json({ error: 'Protagoniste introuvable.' }, { status: 404 });
  await logAudit(user, 'delete_protagonist', { investigationId: id, details: { pid } });
  return NextResponse.json({ ok: true });
}
