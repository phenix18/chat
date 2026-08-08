import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAigleRole, logAudit } from '@/lib/aigle/guard';

export const runtime = 'nodejs';

const ROLES = ['admin', 'analyste', 'lecteur'];

// Attribution du rôle Aigle d'un utilisateur (admin uniquement, §41).
export async function PATCH(request, { params }) {
  const { user, error } = await requireAigleRole('admin');
  if (error) return error;
  const targetId = Number(params.id);
  const body = await request.json().catch(() => null);
  const role = body?.aigleRole;
  if (!ROLES.includes(role)) return NextResponse.json({ error: 'Rôle invalide (admin, analyste, lecteur).' }, { status: 400 });
  const res = await sql`UPDATE users SET aigle_role = ${role} WHERE id = ${targetId} RETURNING id, pseudo, aigle_role`;
  if (!res.rows.length) return NextResponse.json({ error: 'Utilisateur introuvable.' }, { status: 404 });
  await logAudit(user, 'set_aigle_role', { details: { targetId, role } });
  return NextResponse.json({ user: res.rows[0] });
}
