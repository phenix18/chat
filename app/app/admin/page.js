import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { sql } from '@/lib/db';
import AdminPanel from './AdminPanel';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const session = await getSessionUser();
  if (!session) redirect('/');

  const { rows } = await sql`SELECT role, status FROM users WHERE id = ${session.id}`;
  const me = rows[0];
  if (!me || me.status !== 'approved') redirect('/');
  if (me.role !== 'admin') redirect('/app');

  return <AdminPanel />;
}
