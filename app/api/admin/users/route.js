import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAdmin } from '@/lib/guard';

export const runtime = 'nodejs';

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const { rows } = await sql`
    SELECT id, pseudo, role, status, created_at
    FROM users
    ORDER BY (status = 'pending') DESC, created_at DESC
  `;

  return NextResponse.json({ users: rows });
}
