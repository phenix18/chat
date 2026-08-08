import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireAigleRole, logAudit } from '@/lib/aigle/guard';
import { parseCSV, mapCdrRow, mapOmRow } from '@/lib/aigle/normalize';

export const runtime = 'nodejs';
export const maxDuration = 60;

const CDR_COLS = ['investigation_id', 'source_file', 'date', 'heure', 'event_ts', 'caller_original', 'caller_normalized', 'called_original', 'called_normalized', 'duration', 'type', 'imei', 'imsi', 'cell_id', 'mat', 'locality', 'latitude', 'longitude', 'operator'];
const OM_COLS = ['investigation_id', 'source_file', 'date', 'heure', 'event_ts', 'sender_original', 'sender_normalized', 'receiver_original', 'receiver_normalized', 'amount', 'fees', 'type', 'channel', 'agent', 'balance', 'reference', 'status'];

// Insertion par lots de lignes { col: value } dans `table`.
async function bulkInsert(table, cols, records) {
  const BATCH = 500;
  let inserted = 0;
  for (let start = 0; start < records.length; start += BATCH) {
    const slice = records.slice(start, start + BATCH);
    const values = [];
    const tuples = slice.map((rec, i) => {
      const ph = cols.map((_, j) => `$${i * cols.length + j + 1}`);
      cols.forEach((c) => values.push(rec[c] ?? null));
      return `(${ph.join(',')})`;
    });
    const text = `INSERT INTO ${table} (${cols.join(',')}) VALUES ${tuples.join(',')}`;
    await sql.query(text, values);
    inserted += slice.length;
  }
  return inserted;
}

// Import d'un fichier CSV CDR ou Orange Money (analyste+).
// Body JSON : { kind: 'cdr'|'om', filename, csv }
export async function POST(request, { params }) {
  const { user, error } = await requireAigleRole('analyste');
  if (error) return error;
  const id = Number(params.id);
  const inv = await sql`SELECT id, country_code FROM aigle_investigations WHERE id = ${id}`;
  if (!inv.rows.length) return NextResponse.json({ error: 'Enquête introuvable.' }, { status: 404 });
  const cc = inv.rows[0].country_code;

  const body = await request.json().catch(() => null);
  const kind = body?.kind;
  const filename = (body?.filename || 'import.csv').toString().slice(0, 200);
  const csv = body?.csv;
  if (!['cdr', 'om'].includes(kind) || typeof csv !== 'string' || !csv.trim()) {
    return NextResponse.json({ error: 'Paramètres invalides (kind, csv).' }, { status: 400 });
  }

  const raw = parseCSV(csv);
  if (!raw.length) return NextResponse.json({ error: 'Aucune ligne exploitable dans le fichier.' }, { status: 400 });

  let inserted, invalidDates;
  if (kind === 'cdr') {
    const recs = raw.map((r) => ({ ...mapCdrRow(r, cc), investigation_id: id, source_file: filename }));
    invalidDates = recs.filter((r) => !r.event_ts).length;
    inserted = await bulkInsert('aigle_cdr', CDR_COLS, recs);
  } else {
    const recs = raw.map((r) => ({ ...mapOmRow(r, cc), investigation_id: id, source_file: filename }));
    invalidDates = recs.filter((r) => !r.event_ts).length;
    inserted = await bulkInsert('aigle_om', OM_COLS, recs);
  }

  // Traçabilité de l'import (§37).
  await logAudit(user, 'import', { investigationId: id, details: { kind, filename, lignes: inserted, datesInvalides: invalidDates } });
  return NextResponse.json({ ok: true, kind, filename, imported: inserted, invalidDates });
}
