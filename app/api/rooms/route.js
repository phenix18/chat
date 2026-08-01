import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireApprovedUser } from '@/lib/guard';

export const runtime = 'nodejs';

export async function GET() {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const { rows } = await sql`
    SELECT
      r.id, r.name, r.topic, r.locked, r.created_at,
      c.id AS conversation_id,
      (SELECT count(*)::int FROM conversation_members cm WHERE cm.conversation_id = c.id) AS member_count,
      EXISTS(
        SELECT 1 FROM conversation_members cm
        WHERE cm.conversation_id = c.id AND cm.user_id = ${user.id}
      ) AS is_member
    FROM rooms r
    JOIN conversations c ON c.room_id = r.id AND c.type = 'room'
    ORDER BY r.created_at ASC
  `;

  return NextResponse.json({ rooms: rows });
}

export async function POST(request) {
  const { user, error } = await requireApprovedUser();
  if (error) return error;
  if (user.role !== 'admin' && !user.can_create_rooms) {
    return NextResponse.json({ error: "Tu n'as pas le droit de créer des salons." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const name = body?.name?.trim();
  const topic = body?.topic?.trim() || null;
  const locked = Boolean(body?.locked);

  if (!name || name.length < 2 || name.length > 40) {
    return NextResponse.json({ error: 'Le nom du salon doit contenir entre 2 et 40 caractères.' }, { status: 400 });
  }

  const existing = await sql`SELECT id FROM rooms WHERE lower(name) = lower(${name})`;
  if (existing.rows.length > 0) {
    return NextResponse.json({ error: 'Un salon avec ce nom existe déjà.' }, { status: 409 });
  }

  const { rows: roomRows } = await sql`
    INSERT INTO rooms (name, topic, locked, created_by)
    VALUES (${name}, ${topic}, ${locked}, ${user.id})
    RETURNING id, name, topic, locked, created_at
  `;
  const room = roomRows[0];

  const { rows: convRows } = await sql`
    INSERT INTO conversations (type, room_id) VALUES ('room', ${room.id}) RETURNING id
  `;
  const conversationId = convRows[0].id;

  await sql`INSERT INTO conversation_members (conversation_id, user_id) VALUES (${conversationId}, ${user.id})`;

  return NextResponse.json({ room: { ...room, conversation_id: conversationId, member_count: 1, is_member: true } });
}
