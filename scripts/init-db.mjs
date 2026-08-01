import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { sql } from '../lib/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(__dirname, '..', 'lib', 'schema.sql');
const schema = readFileSync(schemaPath, 'utf8');

const statements = schema
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean);

for (const statement of statements) {
  await sql.query(statement);
  console.log('OK:', statement.split('\n')[0].slice(0, 60));
}

console.log('Base de données initialisée.');
process.exit(0);
