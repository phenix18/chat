import pg from 'pg';
import { SCHEMA_STATEMENTS } from './schema.js';

const { Pool } = pg;

let pool;
let schemaReady;

function getConnectionString() {
  return (
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL_NON_POOLING
  );
}

function getPool() {
  if (!pool) {
    const connectionString = getConnectionString();
    if (!connectionString) {
      throw new Error(
        "Aucune URL de base de données trouvée (POSTGRES_URL / DATABASE_URL). Lie une base Postgres au projet Vercel."
      );
    }
    // Un `sslmode=disable` explicite l'emporte (Postgres local / auto-hébergé
    // sans TLS) ; sinon SSL est requis en production ou si l'URL le demande.
    const forceNoSSL = /sslmode=disable/.test(connectionString);
    const useSSL = !forceNoSSL && (/sslmode=require/.test(connectionString) || process.env.NODE_ENV === 'production');
    pool = new Pool({
      connectionString,
      max: 3,
      ssl: useSSL ? { rejectUnauthorized: false } : false,
    });
  }
  return pool;
}

// Crée les tables au premier accès (idempotent). Évite toute étape
// manuelle d'initialisation après le déploiement.
function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const p = getPool();
      for (const statement of SCHEMA_STATEMENTS) {
        await p.query(statement);
      }
    })().catch((err) => {
      schemaReady = undefined;
      throw err;
    });
  }
  return schemaReady;
}

/**
 * Tagged template : sql`SELECT ... WHERE id = ${id}` → requête paramétrée.
 */
export async function sql(strings, ...values) {
  await ensureSchema();
  const text = strings.reduce((acc, part, i) => acc + part + (i < values.length ? `$${i + 1}` : ''), '');
  return getPool().query(text, values);
}

sql.query = async (text, params = []) => {
  await ensureSchema();
  return getPool().query(text, params);
};

export async function query(text, params = []) {
  return sql.query(text, params);
}
