import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

export const SESSION_COOKIE = 'sc_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 jours

export const PSEUDO_REGEX = /^[a-zA-Z0-9_]{3,20}$/;
export const PIN_REGEX = /^\d{6}$/;

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_DURATION_MINUTES = 15;

function getSecretKey() {
  // JWT_SECRET explicite de préférence ; sinon on dérive un secret stable
  // de l'URL de la base (identique sur toutes les instances serverless),
  // pour que l'app fonctionne sans configuration manuelle.
  const secret =
    process.env.JWT_SECRET ||
    (process.env.POSTGRES_URL || process.env.DATABASE_URL || '') + '::securechat-session-v1';
  if (!secret || secret === '::securechat-session-v1') {
    throw new Error("JWT_SECRET manquant et aucune URL de base de données pour en dériver un.");
  }
  return new TextEncoder().encode(secret);
}

export async function hashPin(pin) {
  return bcrypt.hash(pin, 10);
}

export async function verifyPin(pin, hash) {
  return bcrypt.compare(pin, hash);
}

export async function createSessionToken(user) {
  return new SignJWT({ pseudo: user.pseudo, role: user.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(token) {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return { id: Number(payload.sub), pseudo: payload.pseudo, role: payload.role };
  } catch {
    return null;
  }
}

export async function getSessionUser() {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function setSessionCookie(response, token) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(response) {
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}
