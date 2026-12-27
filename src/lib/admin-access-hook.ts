import { after } from 'next/server';
import { deviceLabel, placeLabel, recordAccess, verifiedAccessId } from './admin-access';

// Short-lived optimisation only. The audit primary key also handles multiple
// replicas, token refresh, concurrent tabs and process restarts.
const seen = new Map<string, number>();
export function observeAdminAccess(req: Request, token: string, account: { id: string; email: string }) {
  if (process.env.NODE_ENV !== 'production') return;
  const device = deviceLabel(req.headers.get('user-agent') || '');
  const place = placeLabel(req.headers.get('cf-ipcountry'));
  after(async () => {
    try {
      const session = await verifiedAccessId(token, account);
      if (!session) throw new Error('Missing session');
      if ((seen.get(session.id) ?? 0) > Date.now()) return;
      await recordAccess(account, { ...session, device, place });
      if (seen.size >= 256) seen.clear();
      seen.set(session.id, Date.now() + 600_000);
    } catch {
      console.error('Admin access audit unavailable');
    }
  });
}
