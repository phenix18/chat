import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireApprovedUser } from '@/lib/guard';
import { PIN_REGEX, verifyPin, MAX_FAILED_ATTEMPTS, LOCK_DURATION_MINUTES } from '@/lib/auth';
import { categoryFor } from '@/lib/files';

export const runtime = 'nodejs';

// Déverrouille un partage avec son code PIN et renvoie directement les
// octets du fichier (le client en fait un Blob pour l'aperçu / le
// téléchargement). Tentatives limitées et verrouillage temporaire par
// partage, comme pour la connexion au compte.
export async function POST(request, { params }) {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const shareId = Number(params.id);
  const body = await request.json().catch(() => null);
  const pin = body?.pin;

  if (!pin || !PIN_REGEX.test(pin)) {
    return NextResponse.json({ error: 'Code PIN invalide.' }, { status: 400 });
  }

  const { rows } = await sql`SELECT * FROM shares WHERE id = ${shareId} AND recipient_id = ${user.id}`;
  const share = rows[0];
  if (!share) {
    return NextResponse.json({ error: 'Partage introuvable.' }, { status: 404 });
  }

  if (share.revoked_at) {
    return NextResponse.json({ error: "Ce partage a été révoqué par l'expéditeur." }, { status: 410 });
  }
  if (share.expires_at && new Date(share.expires_at) < new Date()) {
    return NextResponse.json({ error: 'Ce partage a expiré.' }, { status: 410 });
  }
  if (share.one_time && share.viewed_at) {
    return NextResponse.json({ error: 'Ce fichier était en lecture unique et a déjà été consulté.' }, { status: 410 });
  }
  if (share.locked_until && new Date(share.locked_until) > new Date()) {
    const minutesLeft = Math.ceil((new Date(share.locked_until) - new Date()) / 60000);
    return NextResponse.json(
      { error: `Trop de codes incorrects. Réessaie dans ${minutesLeft} min.` },
      { status: 429 }
    );
  }

  const pinOk = await verifyPin(pin, share.pin_hash);
  if (!pinOk) {
    const attempts = share.failed_attempts + 1;
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      await sql`
        UPDATE shares
        SET failed_attempts = 0, locked_until = now() + (${LOCK_DURATION_MINUTES} || ' minutes')::interval
        WHERE id = ${shareId}
      `;
      return NextResponse.json(
        { error: `Trop de codes incorrects. Partage verrouillé ${LOCK_DURATION_MINUTES} minutes.` },
        { status: 429 }
      );
    }
    await sql`UPDATE shares SET failed_attempts = ${attempts} WHERE id = ${shareId}`;
    return NextResponse.json(
      { error: `Code PIN incorrect (${MAX_FAILED_ATTEMPTS - attempts} essai(s) restant(s)).` },
      { status: 401 }
    );
  }

  await sql`
    UPDATE shares
    SET failed_attempts = 0, locked_until = NULL, viewed_at = COALESCE(viewed_at, now())
    WHERE id = ${shareId}
  `;

  const meta = {
    filename: share.filename,
    mimeType: share.mime_type,
    sizeBytes: share.size_bytes,
    allowDownload: share.allow_download,
    category: categoryFor(share.mime_type),
  };

  return new NextResponse(share.file_data, {
    status: 200,
    headers: {
      'Content-Type': share.mime_type,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(share.filename)}`,
      'Cache-Control': 'no-store',
      'X-Share-Meta': JSON.stringify(meta),
    },
  });
}
