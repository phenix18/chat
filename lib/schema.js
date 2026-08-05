// Schéma embarqué en JS (et non lu depuis un .sql) pour être inclus
// dans le bundle serverless : l'app peut ainsi créer ses tables toute
// seule au premier démarrage, sans étape manuelle d'initialisation.
export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    pseudo TEXT NOT NULL,
    pin_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'banned')),
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_ip TEXT`,
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS blocked_ips (
    ip TEXT PRIMARY KEY,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Un partage = un fichier envoyé à un destinataire précis, protégé par son
  // propre code PIN (distinct du PIN de connexion du compte). Le fichier est
  // stocké directement en base (BYTEA) pour un déploiement "zéro config" :
  // pas de bucket S3/Blob à brancher pour démarrer.
  `CREATE TABLE IF NOT EXISTS shares (
    id SERIAL PRIMARY KEY,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    file_data BYTEA NOT NULL,
    pin_hash TEXT NOT NULL,
    allow_download BOOLEAN NOT NULL DEFAULT true,
    one_time BOOLEAN NOT NULL DEFAULT false,
    expires_at TIMESTAMPTZ,
    viewed_at TIMESTAMPTZ,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_pseudo_lower ON users (lower(pseudo))`,
  `CREATE INDEX IF NOT EXISTS idx_shares_recipient ON shares (recipient_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_shares_sender ON shares (sender_id, created_at DESC)`,
];
