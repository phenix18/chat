import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';

export async function requireApprovedUser() {
  const session = await getSessionUser();
  if (!session) {
    return { error: NextResponse.json({ error: 'Non authentifié.' }, { status: 401 }) };
  }

  const { rows } = await sql`SELECT id, pseudo, role, status, can_create_rooms FROM users WHERE id = ${session.id}`;
  const user = rows[0];

  if (!user || user.status !== 'approved') {
    return { error: NextResponse.json({ error: 'Session invalide ou compte non approuvé.' }, { status: 401 }) };
  }

  return { user };
}

export async function requireAdmin() {
  const result = await requireApprovedUser();
  if (result.error) return result;
  if (result.user.role !== 'admin') {
    return { error: NextResponse.json({ error: 'Réservé aux administrateurs.' }, { status: 403 }) };
  }
  return result;
}
