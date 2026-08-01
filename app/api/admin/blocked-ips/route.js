import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAdmin } from '@/lib/guard';
import { getClientIp } from '@/lib/ip';

export const runtime = 'nodejs';

// IPv4, IPv6 ou forme abrégée — validation volontairement souple, la clé
// primaire empêche de toute façon les doublons.
const IP_REGEX = /^[0-9a-fA-F.:]{3,45}$/;

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const { rows } = await sql`SELECT ip, note, created_at FROM blocked_ips ORDER BY created_at DESC`;
  return NextResponse.json({ blockedIps: rows });
}

export async function POST(request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const ip = body?.ip?.trim();
  const note = body?.note?.trim() || null;

  if (!ip || !IP_REGEX.test(ip)) {
    return NextResponse.json({ error: 'Adresse IP invalide.' }, { status: 400 });
  }
  if (ip === getClientIp()) {
    return NextResponse.json({ error: 'Impossible de bloquer votre propre adresse IP.' }, { status: 400 });
  }

  await sql`
    INSERT INTO blocked_ips (ip, note) VALUES (${ip}, ${note})
    ON CONFLICT (ip) DO UPDATE SET note = COALESCE(EXCLUDED.note, blocked_ips.note)
  `;

  const { rows } = await sql`SELECT ip, note, created_at FROM blocked_ips ORDER BY created_at DESC`;
  return NextResponse.json({ blockedIps: rows });
}

export async function DELETE(request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const ip = body?.ip?.trim();
  if (!ip) {
    return NextResponse.json({ error: 'Adresse IP requise.' }, { status: 400 });
  }

  await sql`DELETE FROM blocked_ips WHERE ip = ${ip}`;

  const { rows } = await sql`SELECT ip, note, created_at FROM blocked_ips ORDER BY created_at DESC`;
  return NextResponse.json({ blockedIps: rows });
}
