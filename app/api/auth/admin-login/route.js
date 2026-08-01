import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { PIN_REGEX, hashPin, verifyPin, createSessionToken, setSessionCookie } from '@/lib/auth';
import { getAdminPinHash } from '@/lib/settings';
import { getClientIp, recordUserIp } from '@/lib/ip';

export const runtime = 'nodejs';

const ADMIN_PSEUDO = 'Admin';

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const pin = body?.pin;

  if (!pin || !PIN_REGEX.test(pin)) {
    return NextResponse.json({ error: 'Le code PIN doit contenir exactement 6 chiffres.' }, { status: 400 });
  }

  const adminPinHash = await getAdminPinHash();
  const pinOk = await verifyPin(pin, adminPinHash);
  if (!pinOk) {
    return NextResponse.json({ error: 'Code PIN administrateur incorrect.' }, { status: 401 });
  }

  // Le compte admin est créé automatiquement au premier login réussi.
  const { rows } = await sql`SELECT * FROM users WHERE lower(pseudo) = lower(${ADMIN_PSEUDO})`;
  let admin = rows[0];

  if (!admin) {
    const pinHash = await hashPin(pin);
    const inserted = await sql`
      INSERT INTO users (pseudo, pin_hash, role, status, can_create_rooms)
      VALUES (${ADMIN_PSEUDO}, ${pinHash}, 'admin', 'approved', true)
      RETURNING *
    `;
    admin = inserted.rows[0];
  } else if (admin.role !== 'admin' || admin.status !== 'approved') {
    const fixed = await sql`
      UPDATE users SET role = 'admin', status = 'approved', can_create_rooms = true, failed_attempts = 0, locked_until = NULL
      WHERE id = ${admin.id}
      RETURNING *
    `;
    admin = fixed.rows[0];
  }

  await recordUserIp(admin.id, getClientIp());

  const token = await createSessionToken(admin);
  const response = NextResponse.json({ user: { id: admin.id, pseudo: admin.pseudo, role: admin.role } });
  setSessionCookie(response, token);
  return response;
}
