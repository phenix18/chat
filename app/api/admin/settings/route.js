import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/guard';
import { PIN_REGEX, verifyPin } from '@/lib/auth';
import { getSettings, setSetting, getAdminPinHash, setAdminPin } from '@/lib/settings';

export const runtime = 'nodejs';

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const settings = await getSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });

  if (body.siteName !== undefined) {
    const siteName = String(body.siteName).trim();
    if (!siteName || siteName.length > 40) {
      return NextResponse.json({ error: 'Le nom du site doit contenir entre 1 et 40 caractères.' }, { status: 400 });
    }
    await setSetting('site_name', siteName);
  }

  if (body.maxFileSizeMb !== undefined) {
    const mb = Number(body.maxFileSizeMb);
    if (!Number.isInteger(mb) || mb < 1 || mb > 20) {
      return NextResponse.json({ error: 'La taille max par fichier doit être entre 1 et 20 Mo.' }, { status: 400 });
    }
    await setSetting('max_file_size_mb', mb);
  }

  if (body.openSignup !== undefined) {
    await setSetting('open_signup', Boolean(body.openSignup));
  }

  if (body.newAdminPin !== undefined) {
    const currentPin = body.currentAdminPin;
    const newPin = body.newAdminPin;
    if (!currentPin || !PIN_REGEX.test(currentPin)) {
      return NextResponse.json({ error: 'PIN administrateur actuel requis.' }, { status: 400 });
    }
    if (!newPin || !PIN_REGEX.test(newPin)) {
      return NextResponse.json({ error: 'Le nouveau PIN doit contenir exactement 6 chiffres.' }, { status: 400 });
    }
    const currentHash = await getAdminPinHash();
    const ok = await verifyPin(currentPin, currentHash);
    if (!ok) {
      return NextResponse.json({ error: 'PIN administrateur actuel incorrect.' }, { status: 401 });
    }
    await setAdminPin(newPin);
  }

  const settings = await getSettings();
  return NextResponse.json({ settings });
}
