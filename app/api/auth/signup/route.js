import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { PSEUDO_REGEX, PIN_REGEX, hashPin } from '@/lib/auth';
import { getSetting } from '@/lib/settings';
import { getClientIp, isIpBlocked } from '@/lib/ip';

export const runtime = 'nodejs';

export async function POST(request) {
  const clientIp = getClientIp();
  if (await isIpBlocked(clientIp)) {
    return NextResponse.json({ error: 'Accès bloqué depuis cette adresse IP.' }, { status: 403 });
  }

  const openSignup = (await getSetting('open_signup')) !== 'false';
  if (!openSignup) {
    return NextResponse.json(
      { error: "L'inscription libre est désactivée. Demande à un administrateur de créer ton compte." },
      { status: 403 }
    );
  }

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

  if (pseudo.toLowerCase() === 'admin') {
    return NextResponse.json({ error: 'Ce pseudo est réservé.' }, { status: 400 });
  }

  const existing = await sql`SELECT id FROM users WHERE lower(pseudo) = lower(${pseudo})`;
  if (existing.rows.length > 0) {
    return NextResponse.json({ error: 'Ce pseudo est déjà pris.' }, { status: 409 });
  }

  const pinHash = await hashPin(pin);

  const { rows } = await sql`
    INSERT INTO users (pseudo, pin_hash, role, status, last_ip)
    VALUES (${pseudo}, ${pinHash}, 'user', 'pending', ${clientIp})
    RETURNING id, pseudo, role, status
  `;

  return NextResponse.json({
    user: rows[0],
    message: "Compte créé ! L'administrateur doit approuver ta demande avant ta première connexion.",
  });
}
