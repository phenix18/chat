import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireApprovedUser } from '@/lib/guard';

export const runtime = 'nodejs';

export async function GET() {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const { rows } = await sql`
    SELECT
      c.id,
      c.type,
      r.name AS room_name,
      other.id AS other_user_id,
      other.pseudo AS other_pseudo,
      lm.text AS last_message_text,
      lm.created_at AS last_message_at
    FROM conversation_members cm
    JOIN conversations c ON c.id = cm.conversation_id
    LEFT JOIN rooms r ON r.id = c.room_id AND c.type = 'room'
    LEFT JOIN LATERAL (
      SELECT u.id, u.pseudo
      FROM conversation_members cm2
      JOIN users u ON u.id = cm2.user_id
      WHERE cm2.conversation_id = c.id AND cm2.user_id != ${user.id} AND c.type = 'dm'
      LIMIT 1
    ) other ON true
    LEFT JOIN LATERAL (
      SELECT text, created_at
      FROM messages m
      WHERE m.conversation_id = c.id AND (m.expires_at IS NULL OR m.expires_at > now())
      ORDER BY m.created_at DESC
      LIMIT 1
    ) lm ON true
    WHERE cm.user_id = ${user.id}
    ORDER BY COALESCE(lm.created_at, c.created_at) DESC
  `;

  return NextResponse.json({ conversations: rows });
}

export async function POST(request) {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const targetUserId = Number(body?.targetUserId);

  if (!targetUserId || targetUserId === user.id) {
    return NextResponse.json({ error: 'Destinataire invalide.' }, { status: 400 });
  }

  const { rows: targetRows } = await sql`SELECT id FROM users WHERE id = ${targetUserId} AND status = 'approved'`;
  if (targetRows.length === 0) {
    return NextResponse.json({ error: 'Utilisateur introuvable ou non approuvé.' }, { status: 404 });
  }

  const { rows: existingRows } = await sql`
    SELECT c.id
    FROM conversations c
    WHERE c.type = 'dm'
      AND EXISTS (SELECT 1 FROM conversation_members WHERE conversation_id = c.id AND user_id = ${user.id})
      AND EXISTS (SELECT 1 FROM conversation_members WHERE conversation_id = c.id AND user_id = ${targetUserId})
    LIMIT 1
  `;

  if (existingRows.length > 0) {
    return NextResponse.json({ conversationId: existingRows[0].id });
  }

  const { rows: convRows } = await sql`INSERT INTO conversations (type) VALUES ('dm') RETURNING id`;
  const conversationId = convRows[0].id;

  await sql`
    INSERT INTO conversation_members (conversation_id, user_id)
    VALUES (${conversationId}, ${user.id}), (${conversationId}, ${targetUserId})
  `;

  return NextResponse.json({ conversationId });
}
