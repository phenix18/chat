import { headers } from 'next/headers';
import { sql } from './db';

// Adresse IP réelle du client. Sur Vercel, x-forwarded-for est posé par la
// plateforme elle-même (non falsifiable par le client) ; la première entrée
// est l'IP d'origine.
export function getClientIp() {
  const h = headers();
  const forwarded = h.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return h.get('x-real-ip') || null;
}

export async function isIpBlocked(ip) {
  if (!ip) return false;
  const { rows } = await sql`SELECT 1 FROM blocked_ips WHERE ip = ${ip}`;
  return rows.length > 0;
}

export async function recordUserIp(userId, ip) {
  if (!ip) return;
  await sql`UPDATE users SET last_ip = ${ip} WHERE id = ${userId}`;
}
