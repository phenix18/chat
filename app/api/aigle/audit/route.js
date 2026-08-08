import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAigleRole } from '@/lib/aigle/guard';

export const runtime = 'nodejs';

// Journal d'analyse / traçabilité (admin uniquement, §41).
export async function GET(request) {
  const { error } = await requireAigleRole('admin');
  if (error) return error;
  const { searchParams } = new URL(request.url);
  const limit = Math.min(500, Math.max(1, Number(searchParams.get('limit')) || 200));
  const { rows } = await sql`
    SELECT id, user_id, pseudo, action, investigation_id, pivot, details, ip, engine_version, created_at
    FROM aigle_audit_log ORDER BY created_at DESC LIMIT ${limit}`;
  return NextResponse.json({ entries: rows });
}
