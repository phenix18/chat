import pg from 'pg';

const { Pool } = pg;

let pool;

function getPool() {
  if (!pool) {
    const connectionString = process.env.POSTGRES_URL;
    if (!connectionString) {
      throw new Error("POSTGRES_URL manquant dans les variables d'environnement.");
    }
    const useSSL = /sslmode=require/.test(connectionString) || process.env.NODE_ENV === 'production';
    pool = new Pool({
      connectionString,
      ssl: useSSL ? { rejectUnauthorized: false } : false,
    });
  }
  return pool;
}

/**
 * Tagged template helper mimicking @vercel/postgres's `sql` API on top of `pg`,
 * so route handlers can write `sql`SELECT ... WHERE id = ${id}``.
 */
export function sql(strings, ...values) {
  const text = strings.reduce((acc, part, i) => acc + part + (i < values.length ? `$${i + 1}` : ''), '');
  return getPool().query(text, values);
}

sql.query = (text, params = []) => getPool().query(text, params);

export async function query(text, params = []) {
  return getPool().query(text, params);
}
