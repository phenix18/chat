import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import {
  PSEUDO_REGEX,
  PIN_REGEX,
  verifyPin,
  createSessionToken,
  setSessionCookie,
  MAX_FAILED_ATTEMPTS,
  LOCK_DURATION_MINUTES,
} from '@/lib/auth';
import { getClientIp, isIpBlocked } from '@/lib/ip';

export const runtime = 'nodejs';

const STATUS_MESSAGES = {
  pending: "Ta demande est en attente d'approbation par un administrateur.",
  rejected: 'Ta demande a été refusée par un administrateur.',
  banned: 'Ce compte a été suspendu par un administrateur.',
};

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const pseudo = body?.pseudo?.trim();
  const pin = body?.pin;

  if (!pseudo || !PSEUDO_REGEX.test(pseudo) || !pin || !PIN_REGEX.test(pin)) {
    return NextResponse.json({ error: 'Pseudo ou code PIN invalide.' }, { status: 400 });
  }

  const clientIp = getClientIp();
  if (await isIpBlocked(clientIp)) {
    return NextResponse.json({ error: 'Accès bloqué depuis cette adresse IP.' }, { status: 403 });
  }

  const { rows } = await sql`SELECT * FROM users WHERE lower(pseudo) = lower(${pseudo})`;
  const user = rows[0];

  if (!user) {
    return NextResponse.json({ error: 'Pseudo ou code PIN incorrect.' }, { status: 401 });
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    const minutesLeft = Math.ceil((new Date(user.locked_until) - new Date()) / 60000);
    return NextResponse.json(
      { error: `Compte temporairement verrouillé après trop d'essais. Réessaie dans ${minutesLeft} min.` },
      { status: 429 }
    );
  }

  const pinOk = await verifyPin(pin, user.pin_hash);

  if (!pinOk) {
    const attempts = user.failed_attempts + 1;
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      await sql`
        UPDATE users
        SET failed_attempts = 0, locked_until = now() + (${LOCK_DURATION_MINUTES} || ' minutes')::interval
        WHERE id = ${user.id}
      `;
      return NextResponse.json(
        { error: `Trop d'essais incorrects. Compte verrouillé ${LOCK_DURATION_MINUTES} minutes.` },
        { status: 429 }
      );
    }
    await sql`UPDATE users SET failed_attempts = ${attempts} WHERE id = ${user.id}`;
    return NextResponse.json(
      { error: `Pseudo ou code PIN incorrect (${MAX_FAILED_ATTEMPTS - attempts} essai(s) restant(s)).` },
      { status: 401 }
    );
  }

  if (user.status !== 'approved') {
    return NextResponse.json({ error: STATUS_MESSAGES[user.status] || 'Compte non autorisé.', status: user.status }, { status: 403 });
  }

  await sql`UPDATE users SET failed_attempts = 0, locked_until = NULL, last_ip = ${clientIp} WHERE id = ${user.id}`;

  const token = await createSessionToken(user);
  const response = NextResponse.json({ user: { id: user.id, pseudo: user.pseudo, role: user.role } });
  setSessionCookie(response, token);
  return response;
}
