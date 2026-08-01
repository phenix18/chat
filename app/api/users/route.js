import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireApprovedUser } from '@/lib/guard';

export const runtime = 'nodejs';

export async function GET() {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const { rows } = await sql`
    SELECT id, pseudo, role
    FROM users
    WHERE status = 'approved' AND id != ${user.id}
    ORDER BY pseudo ASC
  `;

  return NextResponse.json({ users: rows });
}
