import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAdmin } from '@/lib/guard';
import { PSEUDO_REGEX, PIN_REGEX, hashPin } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const { rows } = await sql`
    SELECT id, pseudo, role, status, can_create_rooms, last_ip, created_at
    FROM users
    ORDER BY (status = 'pending') DESC, created_at DESC
  `;

  return NextResponse.json({ users: rows });
}

// Création directe d'un compte par l'admin (auto-approuvé), utile
// notamment quand l'inscription libre est désactivée.
export async function POST(request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const pseudo = body?.pseudo?.trim();
  const pin = body?.pin;
  const canCreateRooms = Boolean(body?.canCreateRooms);

  if (!pseudo || !PSEUDO_REGEX.test(pseudo)) {
    return NextResponse.json(
      { error: 'Le pseudo doit contenir entre 3 et 20 caractères (lettres, chiffres, underscore).' },
      { status: 400 }
    );
  }
  if (!pin || !PIN_REGEX.test(pin)) {
    return NextResponse.json({ error: 'Le code PIN doit contenir exactement 6 chiffres.' }, { status: 400 });
  }
  if (pseudo.toLowerCase() === 'admin') {
    return NextResponse.json({ error: 'Ce pseudo est réservé.' }, { status: 400 });
  }

  const existing = await sql`SELECT id FROM users WHERE lower(pseudo) = lower(${pseudo})`;
  if (existing.rows.length > 0) {
    return NextResponse.json({ error: 'Ce pseudo est déjà pris.' }, { status: 409 });
  }

  const pinHash = await hashPin(pin);
  const { rows } = await sql`
    INSERT INTO users (pseudo, pin_hash, role, status, can_create_rooms)
    VALUES (${pseudo}, ${pinHash}, 'user', 'approved', ${canCreateRooms})
    RETURNING id, pseudo, role, status, can_create_rooms, created_at
  `;

  return NextResponse.json({ user: rows[0] });
}
