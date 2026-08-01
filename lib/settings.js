import { sql } from './db';
import { hashPin } from './auth';

const DEFAULTS = {
  site_name: 'SecureChat',
  ephemeral_seconds: '10',
  open_signup: 'true',
};

// Le PIN admin par défaut (modifiable ensuite depuis le panneau
// d'administration). Reste synchronisé avec ADMIN_PIN pour la première
// mise en route si aucun réglage n'existe encore en base.
function defaultAdminPin() {
  return process.env.ADMIN_PIN || '763609';
}

export async function getSetting(key) {
  const { rows } = await sql`SELECT value FROM settings WHERE key = ${key}`;
  if (rows.length > 0) return rows[0].value;
  return DEFAULTS[key] ?? null;
}

export async function getSettings() {
  const { rows } = await sql`SELECT key, value FROM settings`;
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    siteName: map.site_name ?? DEFAULTS.site_name,
    ephemeralSeconds: Number(map.ephemeral_seconds ?? DEFAULTS.ephemeral_seconds),
    openSignup: (map.open_signup ?? DEFAULTS.open_signup) === 'true',
  };
}

export async function setSetting(key, value) {
  await sql`
    INSERT INTO settings (key, value) VALUES (${key}, ${String(value)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
  `;
}

// Renvoie le hash du PIN admin courant, en le créant depuis ADMIN_PIN
// (ou la valeur par défaut) au tout premier accès.
export async function getAdminPinHash() {
  const { rows } = await sql`SELECT value FROM settings WHERE key = 'admin_pin_hash'`;
  if (rows.length > 0) return rows[0].value;
  const hash = await hashPin(defaultAdminPin());
  await setSetting('admin_pin_hash', hash);
  return hash;
}

export async function setAdminPin(pin) {
  const hash = await hashPin(pin);
  await setSetting('admin_pin_hash', hash);
}
