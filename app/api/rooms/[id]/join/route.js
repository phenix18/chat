import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireApprovedUser } from '@/lib/guard';

export const runtime = 'nodejs';

export async function POST(request, { params }) {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const roomId = Number(params.id);
  const { rows: roomRows } = await sql`
    SELECT r.locked, c.id AS conversation_id
    FROM rooms r
    JOIN conversations c ON c.room_id = r.id AND c.type = 'room'
    WHERE r.id = ${roomId}
  `;
  const room = roomRows[0];
  if (!room) {
    return NextResponse.json({ error: 'Salon introuvable.' }, { status: 404 });
  }
  if (room.locked) {
    return NextResponse.json({ error: 'Ce salon est verrouillé, un administrateur doit t\'y ajouter.' }, { status: 403 });
  }

  await sql`
    INSERT INTO conversation_members (conversation_id, user_id)
    VALUES (${room.conversation_id}, ${user.id})
    ON CONFLICT DO NOTHING
  `;

  return NextResponse.json({ ok: true, conversation_id: room.conversation_id });
}
