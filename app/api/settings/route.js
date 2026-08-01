import { NextResponse } from 'next/server';
import { getSettings } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Réglages publics, lus sur l'écran de connexion (avant authentification).
export async function GET() {
  const { siteName, openSignup } = await getSettings();
  return NextResponse.json({ siteName, openSignup });
}
