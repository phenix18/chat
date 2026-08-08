import { NextResponse } from 'next/server';
import { requireAigleRole } from '@/lib/aigle/guard';
import { ENGINE_VERSION } from '@/lib/aigle/normalize';

export const runtime = 'nodejs';

// Rôle Aigle effectif de l'utilisateur courant.
export async function GET() {
  const { user, error } = await requireAigleRole('lecteur');
  if (error) return error;
  return NextResponse.json({ pseudo: user.pseudo, role: user.aigleRole, engine: ENGINE_VERSION });
}
