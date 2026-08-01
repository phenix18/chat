import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAdmin } from '@/lib/guard';

export const runtime = 'nodejs';

const STATUS_TRANSITIONS = {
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

  const { rows: targetRows } = await sql`SELECT id, role, status, can_create_rooms FROM users WHERE id = ${userId}`;
  const target = targetRows[0];
  if (!target) {
    return NextResponse.json({ error: 'Utilisateur introuvable.' }, { status: 404 });
  }

  // Droits d'accès : promouvoir/rétrograder administrateur, autoriser la création de salons.
  if (action === 'promote' || action === 'demote') {
    if (action === 'demote') {
      if (target.role !== 'admin') {
        return NextResponse.json({ error: 'Cet utilisateur n\'est pas administrateur.' }, { status: 409 });
      }
      const { rows: adminCountRows } = await sql`SELECT count(*)::int AS n FROM users WHERE role = 'admin'`;
      if (adminCountRows[0].n <= 1) {
        return NextResponse.json({ error: 'Impossible de rétrograder le dernier administrateur.' }, { status: 400 });
      }
    }
    const newRole = action === 'promote' ? 'admin' : 'user';
    const { rows } = await sql`
      UPDATE users SET role = ${newRole}, can_create_rooms = (can_create_rooms OR ${newRole === 'admin'})
      WHERE id = ${userId}
      RETURNING id, pseudo, role, status, can_create_rooms
    `;
    return NextResponse.json({ user: rows[0] });
  }

  if (action === 'grant_rooms' || action === 'revoke_rooms') {
    const value = action === 'grant_rooms';
    const { rows } = await sql`
      UPDATE users SET can_create_rooms = ${value} WHERE id = ${userId}
      RETURNING id, pseudo, role, status, can_create_rooms
    `;
    return NextResponse.json({ user: rows[0] });
  }

  const transition = STATUS_TRANSITIONS[action];
  if (!transition) {
    return NextResponse.json({ error: 'Action inconnue.' }, { status: 400 });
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
    RETURNING id, pseudo, role, status, can_create_rooms
  `;

  return NextResponse.json({ user: rows[0] });
}

export async function DELETE(request, { params }) {
  const { user: admin, error } = await requireAdmin();
  if (error) return error;

  const userId = Number(params.id);
  if (userId === admin.id) {
    return NextResponse.json({ error: 'Impossible de supprimer votre propre compte.' }, { status: 400 });
  }

  const { rows: targetRows } = await sql`SELECT id, role FROM users WHERE id = ${userId}`;
  const target = targetRows[0];
  if (!target) {
    return NextResponse.json({ error: 'Utilisateur introuvable.' }, { status: 404 });
  }
  if (target.role === 'admin') {
    return NextResponse.json({ error: 'Impossible de supprimer un administrateur.' }, { status: 400 });
  }

  await sql`DELETE FROM users WHERE id = ${userId}`;
  return NextResponse.json({ ok: true });
}
