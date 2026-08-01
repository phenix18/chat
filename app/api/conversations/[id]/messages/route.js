import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireApprovedUser } from '@/lib/guard';
import { getSetting } from '@/lib/settings';

export const runtime = 'nodejs';

async function assertMembership(conversationId, userId) {
  const { rows } = await sql`
    SELECT 1 FROM conversation_members WHERE conversation_id = ${conversationId} AND user_id = ${userId}
  `;
  return rows.length > 0;
}

export async function GET(request, { params }) {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const conversationId = Number(params.id);
  const isMember = await assertMembership(conversationId, user.id);
  if (!isMember) {
    return NextResponse.json({ error: "Tu n'es pas membre de cette conversation." }, { status: 403 });
  }

  await sql`DELETE FROM messages WHERE conversation_id = ${conversationId} AND expires_at IS NOT NULL AND expires_at <= now()`;

  const { rows } = await sql`
    SELECT m.id, m.text, m.ephemeral, m.expires_at, m.created_at, m.sender_id, u.pseudo AS sender_pseudo
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.conversation_id = ${conversationId}
    ORDER BY m.created_at ASC
    LIMIT 200
  `;

  return NextResponse.json({ messages: rows });
}

export async function POST(request, { params }) {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const conversationId = Number(params.id);
  const isMember = await assertMembership(conversationId, user.id);
  if (!isMember) {
    return NextResponse.json({ error: "Tu n'es pas membre de cette conversation." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const text = body?.text?.trim();
  const ephemeral = Boolean(body?.ephemeral);

  if (!text || text.length > 2000) {
    return NextResponse.json({ error: 'Message vide ou trop long (2000 caractères max).' }, { status: 400 });
  }

  let expiresAt = null;
  if (ephemeral) {
    const ephemeralSeconds = Number(await getSetting('ephemeral_seconds')) || 10;
    expiresAt = new Date(Date.now() + ephemeralSeconds * 1000).toISOString();
  }

  const { rows } = await sql`
    INSERT INTO messages (conversation_id, sender_id, text, ephemeral, expires_at)
    VALUES (${conversationId}, ${user.id}, ${text}, ${ephemeral}, ${expiresAt})
    RETURNING id, text, ephemeral, expires_at, created_at, sender_id
  `;

  return NextResponse.json({ message: { ...rows[0], sender_pseudo: user.pseudo } });
}
