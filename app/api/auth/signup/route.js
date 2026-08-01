import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { PSEUDO_REGEX, PIN_REGEX, hashPin } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const pseudo = body?.pseudo?.trim();
  const pin = body?.pin;

  if (!pseudo || !PSEUDO_REGEX.test(pseudo)) {
    return NextResponse.json(
      { error: 'Le pseudo doit contenir entre 3 et 20 caractères (lettres, chiffres, underscore).' },
      { status: 400 }
    );
  }
  if (!pin || !PIN_REGEX.test(pin)) {
    return NextResponse.json({ error: 'Le code PIN doit contenir exactement 6 chiffres.' }, { status: 400 });
  }

  const existing = await sql`SELECT id FROM users WHERE lower(pseudo) = lower(${pseudo})`;
  if (existing.rows.length > 0) {
    return NextResponse.json({ error: 'Ce pseudo est déjà pris.' }, { status: 409 });
  }

  const { rows: countRows } = await sql`SELECT count(*)::int AS count FROM users`;
  const isFirstUser = countRows[0].count === 0;
  const pinHash = await hashPin(pin);

  const { rows } = await sql`
    INSERT INTO users (pseudo, pin_hash, role, status)
    VALUES (${pseudo}, ${pinHash}, ${isFirstUser ? 'admin' : 'user'}, ${isFirstUser ? 'approved' : 'pending'})
    RETURNING id, pseudo, role, status
  `;

  const user = rows[0];
  return NextResponse.json({
    user,
    message: isFirstUser
      ? 'Compte administrateur créé et approuvé automatiquement (premier compte du système).'
      : 'Compte créé. Un administrateur doit approuver ta demande avant que tu puisses te connecter.',
  });
}
