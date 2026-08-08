import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requireApprovedUser } from '@/lib/guard';
import { getClientIp } from '@/lib/ip';
import { ENGINE_VERSION } from '@/lib/aigle/normalize';

// Hiérarchie des rôles Aigle (§41) : lecteur < analyste < admin.
const RANK = { lecteur: 1, analyste: 2, admin: 3 };

// Un administrateur du chat est aussi administrateur Aigle, quel que soit aigle_role.
function effectiveAigleRole(user) {
  if (user.role === 'admin') return 'admin';
  return user.aigle_role || 'lecteur';
}

// Exige un utilisateur approuvé avec au moins le rôle Aigle demandé.
export async function requireAigleRole(minRole) {
  const base = await requireApprovedUser();
  if (base.error) return base;
  const { rows } = await sql`SELECT aigle_role FROM users WHERE id = ${base.user.id}`;
  const user = { ...base.user, aigle_role: rows[0]?.aigle_role || 'lecteur' };
  const role = effectiveAigleRole(user);
  if (RANK[role] < RANK[minRole]) {
    return { error: NextResponse.json({ error: `Accès refusé : rôle « ${minRole} » requis.` }, { status: 403 }) };
  }
  return { user: { ...user, aigleRole: role } };
}

// Écrit une entrée dans le journal d'analyse (traçabilité).
export async function logAudit(user, action, { investigationId = null, pivot = null, details = null } = {}) {
  try {
    await sql`
      INSERT INTO aigle_audit_log (user_id, pseudo, action, investigation_id, pivot, details, ip, engine_version)
      VALUES (${user?.id ?? null}, ${user?.pseudo ?? null}, ${action}, ${investigationId}, ${pivot},
              ${details ? JSON.stringify(details) : null}, ${getClientIp()}, ${ENGINE_VERSION})
    `;
  } catch {
    // Le journal ne doit jamais bloquer l'analyse.
  }
}

export { ENGINE_VERSION };
