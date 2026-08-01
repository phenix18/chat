import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAdmin } from '@/lib/guard';

export const runtime = 'nodejs';

const TRANSITIONS = {
  approve: { from: 'pending', to: 'approved' },
  reject: { from: 'pending', to: 'rejected' },
  ban: { from: 'approved', to: 'banned' },
  unban: { from: 'banned', to: 'approved' },
};

export async function PATCH(request, { params }) {
  const { error } = await requireAdmin();
  if (error) return error;

  const userId = Number(params.id);
  const body = await request.json().catch(() => null);
  const action = body?.action;
  const transition = TRANSITIONS[action];

  if (!transition) {
    return NextResponse.json({ error: 'Action inconnue.' }, { status: 400 });
  }

  const { rows: targetRows } = await sql`SELECT id, role, status FROM users WHERE id = ${userId}`;
  const target = targetRows[0];
  if (!target) {
    return NextResponse.json({ error: 'Utilisateur introuvable.' }, { status: 404 });
  }
  if (target.role === 'admin' && action === 'ban') {
    return NextResponse.json({ error: 'Impossible de bannir un administrateur.' }, { status: 400 });
  }
  if (target.status !== transition.from) {
    return NextResponse.json({ error: `Cet utilisateur n'est pas dans l'état "${transition.from}".` }, { status: 409 });
  }

  const { rows } = await sql`
    UPDATE users SET status = ${transition.to}, failed_attempts = 0, locked_until = NULL
    WHERE id = ${userId}
    RETURNING id, pseudo, role, status
  `;

  return NextResponse.json({ user: rows[0] });
}
