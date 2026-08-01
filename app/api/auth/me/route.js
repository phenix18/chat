import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { getSessionUser, clearSessionCookie } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const { rows } = await sql`SELECT id, pseudo, role, status FROM users WHERE id = ${session.id}`;
  const user = rows[0];

  if (!user || user.status !== 'approved') {
    const response = NextResponse.json({ user: null }, { status: 401 });
    clearSessionCookie(response);
    return response;
  }

  return NextResponse.json({ user });
}
