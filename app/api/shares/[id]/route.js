import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireApprovedUser } from '@/lib/guard';

export const runtime = 'nodejs';

// Révocation par l'expéditeur : coupe immédiatement l'accès du destinataire,
// même s'il n'a pas encore consulté le fichier.
export async function DELETE(request, { params }) {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const shareId = Number(params.id);
  const { rows } = await sql`SELECT sender_id FROM shares WHERE id = ${shareId}`;
  const share = rows[0];
  if (!share) {
    return NextResponse.json({ error: 'Partage introuvable.' }, { status: 404 });
  }
  if (share.sender_id !== user.id) {
    return NextResponse.json({ error: 'Seul l\'expéditeur peut révoquer ce partage.' }, { status: 403 });
  }

  await sql`UPDATE shares SET revoked_at = now() WHERE id = ${shareId} AND revoked_at IS NULL`;
  return NextResponse.json({ ok: true });
}
