import { sql } from '@/lib/db';

// Charge une enquête et l'ensemble de ses lignes normalisées (CDR + OM).
// Utilisé par toutes les routes d'analyse.
export async function loadInvestigation(id) {
  const inv = await sql`SELECT id, code, nom, description, country_code, created_at FROM aigle_investigations WHERE id = ${id}`;
  if (!inv.rows.length) return null;
  const [cdr, om] = await Promise.all([
    sql`SELECT caller_normalized, called_normalized, duration, event_ts, type, imei, imsi, cell_id, mat, locality, latitude, longitude
        FROM aigle_cdr WHERE investigation_id = ${id}`,
    sql`SELECT sender_normalized, receiver_normalized, amount, event_ts, type
        FROM aigle_om WHERE investigation_id = ${id}`,
  ]);
  return { investigation: inv.rows[0], cdr: cdr.rows, om: om.rows };
}

// Résout la liste de numéros normalisés d'un pivot : soit un numéro brut,
// soit tous les numéros d'un protagoniste (pivot=protagonist:<id>).
export async function resolvePivot(investigationId, pivot) {
  if (!pivot) return { numbers: [], label: '' };
  const m = String(pivot).match(/^protagonist:(\d+)$/);
  if (m) {
    const { rows } = await sql`
      SELECT p.nom, n.numero_normalise
      FROM aigle_protagonists p
      LEFT JOIN aigle_numbers n ON n.protagonist_id = p.id
      WHERE p.id = ${Number(m[1])} AND p.investigation_id = ${investigationId}`;
    if (!rows.length) return { numbers: [], label: '' };
    return { numbers: rows.map((r) => r.numero_normalise).filter(Boolean), label: rows[0].nom };
  }
  return { numbers: [String(pivot)], label: String(pivot) };
}
