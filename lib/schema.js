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
    can_create_rooms BOOLEAN NOT NULL DEFAULT false,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS can_create_rooms BOOLEAN NOT NULL DEFAULT false`,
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
  `CREATE TABLE IF NOT EXISTS rooms (
    id SERIAL PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    topic TEXT,
    locked BOOLEAN NOT NULL DEFAULT false,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS conversations (
    id SERIAL PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('dm', 'room')),
    room_id INTEGER REFERENCES rooms(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS conversation_members (
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (conversation_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    ephemeral BOOLEAN NOT NULL DEFAULT false,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_pseudo_lower ON users (lower(pseudo))`,
  `CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages (conversation_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_conversation_members_user ON conversation_members (user_id)`,

  // ── Aigle : analyse forensique CDR & Orange Money ─────────────────────────
  // Rôle applicatif Aigle (distinct du rôle chat) : admin / analyste / lecteur (§41).
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS aigle_role TEXT NOT NULL DEFAULT 'lecteur' CHECK (aigle_role IN ('admin', 'analyste', 'lecteur'))`,
  `CREATE TABLE IF NOT EXISTS aigle_investigations (
    id SERIAL PRIMARY KEY,
    code TEXT,
    nom TEXT NOT NULL,
    description TEXT,
    country_code TEXT NOT NULL DEFAULT '226',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS aigle_protagonists (
    id SERIAL PRIMARY KEY,
    investigation_id INTEGER NOT NULL REFERENCES aigle_investigations(id) ON DELETE CASCADE,
    nom TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'Non précisé',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS aigle_numbers (
    id SERIAL PRIMARY KEY,
    protagonist_id INTEGER NOT NULL REFERENCES aigle_protagonists(id) ON DELETE CASCADE,
    numero_original TEXT NOT NULL,
    numero_normalise TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS aigle_cdr (
    id SERIAL PRIMARY KEY,
    investigation_id INTEGER NOT NULL REFERENCES aigle_investigations(id) ON DELETE CASCADE,
    source_file TEXT,
    date TEXT, heure TEXT, event_ts TIMESTAMPTZ,
    caller_original TEXT, caller_normalized TEXT,
    called_original TEXT, called_normalized TEXT,
    duration INTEGER, type TEXT,
    imei TEXT, imsi TEXT, cell_id TEXT, mat TEXT, locality TEXT,
    latitude DOUBLE PRECISION, longitude DOUBLE PRECISION, operator TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS aigle_om (
    id SERIAL PRIMARY KEY,
    investigation_id INTEGER NOT NULL REFERENCES aigle_investigations(id) ON DELETE CASCADE,
    source_file TEXT,
    date TEXT, heure TEXT, event_ts TIMESTAMPTZ,
    sender_original TEXT, sender_normalized TEXT,
    receiver_original TEXT, receiver_normalized TEXT,
    amount NUMERIC, fees NUMERIC, type TEXT, channel TEXT, agent TEXT,
    balance NUMERIC, reference TEXT, status TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Journal d'analyse / traçabilité des accès (§37, §41).
  `CREATE TABLE IF NOT EXISTS aigle_audit_log (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    pseudo TEXT,
    action TEXT NOT NULL,
    investigation_id INTEGER,
    pivot TEXT,
    details TEXT,
    ip TEXT,
    engine_version TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_aigle_cdr_inv ON aigle_cdr (investigation_id)`,
  `CREATE INDEX IF NOT EXISTS idx_aigle_cdr_caller ON aigle_cdr (investigation_id, caller_normalized)`,
  `CREATE INDEX IF NOT EXISTS idx_aigle_cdr_called ON aigle_cdr (investigation_id, called_normalized)`,
  `CREATE INDEX IF NOT EXISTS idx_aigle_om_inv ON aigle_om (investigation_id)`,
  `CREATE INDEX IF NOT EXISTS idx_aigle_om_sender ON aigle_om (investigation_id, sender_normalized)`,
  `CREATE INDEX IF NOT EXISTS idx_aigle_om_receiver ON aigle_om (investigation_id, receiver_normalized)`,
  `CREATE INDEX IF NOT EXISTS idx_aigle_audit ON aigle_audit_log (created_at DESC)`,
];
