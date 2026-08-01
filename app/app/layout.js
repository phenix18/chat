import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { sql } from '@/lib/db';
import { SessionProvider } from '@/components/SessionProvider';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }) {
  const session = await getSessionUser();
  if (!session) redirect('/');

  const { rows } = await sql`SELECT id, pseudo, role, status FROM users WHERE id = ${session.id}`;
  const user = rows[0];
  if (!user || user.status !== 'approved') redirect('/');

  return <SessionProvider user={user}>{children}</SessionProvider>;
}
