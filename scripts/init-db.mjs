// Optionnel : l'app crée désormais ses tables toute seule au premier accès.
// Ce script reste utile pour initialiser la base manuellement si besoin.
import { sql } from '../lib/db.js';
import { SCHEMA_STATEMENTS } from '../lib/schema.js';

for (const statement of SCHEMA_STATEMENTS) {
  await sql.query(statement);
  console.log('OK:', statement.split('\n')[0].slice(0, 60));
}

console.log('Base de données initialisée.');
process.exit(0);
