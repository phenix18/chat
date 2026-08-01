import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { sql } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { SessionProvider } from '@/components/SessionProvider';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }) {
  const session = await getSessionUser();
  if (!session) redirect('/');

  const { rows } = await sql`SELECT id, pseudo, role, status, can_create_rooms FROM users WHERE id = ${session.id}`;
  const user = rows[0];
  if (!user || user.status !== 'approved') redirect('/');

  const settings = await getSettings();

  return <SessionProvider user={{ ...user, settings }}>{children}</SessionProvider>;
}
