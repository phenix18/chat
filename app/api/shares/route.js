import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireApprovedUser } from '@/lib/guard';
import { PIN_REGEX, hashPin } from '@/lib/auth';
import { getSetting } from '@/lib/settings';
import { isAllowedFile, categoryFor } from '@/lib/files';

export const runtime = 'nodejs';

const EXPIRY_HOURS = new Set([1, 24, 72, 168]); // 1h, 24h, 3j, 7j

function shareMeta(row, box) {
  const now = Date.now();
  const expiresAt = row.expires_at ? new Date(row.expires_at) : null;
  const lockedUntil = row.locked_until ? new Date(row.locked_until) : null;
  return {
    id: row.id,
    filename: row.filename,
    mimeType: row.mime_type,
    category: categoryFor(row.mime_type),
    sizeBytes: row.size_bytes,
    allowDownload: row.allow_download,
    oneTime: row.one_time,
    expiresAt: row.expires_at,
    viewedAt: row.viewed_at,
    revokedAt: row.revoked_at,
    failedAttempts: row.failed_attempts,
    lockedUntil: row.locked_until,
    createdAt: row.created_at,
    otherPseudo: box === 'received' ? row.sender_pseudo : row.recipient_pseudo,
    isExpired: !!expiresAt && expiresAt.getTime() < now,
    isRevoked: !!row.revoked_at,
    isLockedOut: !!lockedUntil && lockedUntil.getTime() > now,
    isConsumed: row.one_time && !!row.viewed_at,
  };
}

export async function GET(request) {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const box = new URL(request.url).searchParams.get('box') === 'sent' ? 'sent' : 'received';

  const { rows } =
    box === 'sent'
      ? await sql`
          SELECT s.*, r.pseudo AS recipient_pseudo
          FROM shares s JOIN users r ON r.id = s.recipient_id
          WHERE s.sender_id = ${user.id}
          ORDER BY s.created_at DESC
        `
      : await sql`
          SELECT s.*, u.pseudo AS sender_pseudo
          FROM shares s JOIN users u ON u.id = s.sender_id
          WHERE s.recipient_id = ${user.id}
          ORDER BY s.created_at DESC
        `;

  return NextResponse.json({ shares: rows.map((r) => shareMeta(r, box)) });
}

export async function POST(request) {
  const { user, error } = await requireApprovedUser();
  if (error) return error;

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });

  const file = form.get('file');
  const recipientId = Number(form.get('recipientId'));
  const pin = String(form.get('pin') || '');
  const allowDownload = form.get('allowDownload') !== 'false';
  const oneTime = form.get('oneTime') === 'true';
  const expiresInHours = form.get('expiresInHours') ? Number(form.get('expiresInHours')) : null;

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Choisis un fichier à envoyer.' }, { status: 400 });
  }
  if (!recipientId || recipientId === user.id) {
    return NextResponse.json({ error: 'Choisis un destinataire valide.' }, { status: 400 });
  }
  if (!PIN_REGEX.test(pin)) {
    return NextResponse.json({ error: 'Le code PIN de protection doit contenir exactement 6 chiffres.' }, { status: 400 });
  }
  if (expiresInHours !== null && !EXPIRY_HOURS.has(expiresInHours)) {
    return NextResponse.json({ error: 'Durée d\'expiration invalide.' }, { status: 400 });
  }
  if (!isAllowedFile(file.name, file.type)) {
    return NextResponse.json(
      { error: 'Type de fichier non autorisé. Formats acceptés : Word, PDF, image, audio, vidéo.' },
      { status: 400 }
    );
  }

  const maxFileSizeMb = await getSetting('max_file_size_mb');
  const maxBytes = Number(maxFileSizeMb) * 1024 * 1024;
  if (file.size > maxBytes) {
    return NextResponse.json({ error: `Le fichier dépasse la taille maximale autorisée (${maxFileSizeMb} Mo).` }, { status: 400 });
  }

  const { rows: recipientRows } = await sql`SELECT id FROM users WHERE id = ${recipientId} AND status = 'approved'`;
  if (recipientRows.length === 0) {
    return NextResponse.json({ error: 'Destinataire introuvable ou non approuvé.' }, { status: 404 });
  }

  const pinHash = await hashPin(pin);
  const buffer = Buffer.from(await file.arrayBuffer());
  const expiresAtClause = expiresInHours ? `now() + interval '${expiresInHours} hours'` : null;

  const { rows } = await sql.query(
    `INSERT INTO shares
      (sender_id, recipient_id, filename, mime_type, size_bytes, file_data, pin_hash, allow_download, one_time, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, ${expiresAtClause ? expiresAtClause : 'NULL'})
     RETURNING id, created_at`,
    [user.id, recipientId, file.name.slice(0, 200), file.type || 'application/octet-stream', file.size, buffer, pinHash, allowDownload, oneTime]
  );

  return NextResponse.json({ share: rows[0] });
}
