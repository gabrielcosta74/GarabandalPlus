import { createHash } from 'node:crypto';
import { Resend } from 'resend';
import { renderAdminAccessEmail } from './email/system';
import { supabaseServer } from './supabase';

const action = 'admin_sign_in';
type Admin = { id: string; email: string };
type Delivery = 'pending' | 'sent' | 'failed' | 'unavailable';

export function alertMode() {
  if (process.env.NODE_ENV !== 'production') return 'local';
  return process.env.RESEND_API_KEY ? 'enabled' : 'unavailable';
}

// The audit table already has a UUID primary key. A stable, domain-specific UUID
// makes concurrent requests for the same verified Auth session one event.
export function accessId(userId: string, sessionId: string) {
  const hex = createHash('sha256').update('admin-access:v1:' + userId + ':' + sessionId).digest('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), '8' + hex.slice(13, 16), '8' + hex.slice(17, 20), hex.slice(20, 32)].join('-');
}

export function deviceLabel(agent: string) {
  const browser = /Edg(e|A|iOS)?\//.test(agent) ? 'Edge'
    : /Firefox|FxiOS/.test(agent) ? 'Firefox'
    : /Chrome|CriOS/.test(agent) ? 'Chrome'
    : /Safari/.test(agent) ? 'Safari' : 'Navegador';
  const system = /iPhone|iPod/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad'
    : /Android/.test(agent) ? 'Android' : /Windows/.test(agent) ? 'Windows'
    : /Macintosh/.test(agent) ? 'Mac' : /Linux/.test(agent) ? 'Linux' : '';
  return [browser, system].filter(Boolean).join(' · ');
}

export async function verifiedAccessId(token: string, user: Admin) {
  if (!supabaseServer) return null;
  const { data, error } = await supabaseServer.auth.getClaims(token);
  const claims = data?.claims;
  if (error || claims?.sub !== user.id || !claims.session_id) return null;
  return { id: accessId(user.id, claims.session_id), mfa: claims.aal === 'aal2' };
}

/** Cloudflare adds the visitor's country. It only helps to recognise an access, never to allow one. */
export function placeLabel(country: string | null) {
  if (!country || !/^[A-Z]{2}$/.test(country) || country === 'XX') return null;
  return new Intl.DisplayNames(['pt-PT'], { type: 'region' }).of(country) ?? null;
}

type Access = { id: string; device: string; place: string | null; mfa: boolean };

async function notify(email: string, access: Access, timestamp: string) {
  const when = new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Lisbon',
  }).format(new Date(timestamp));
  const { subject, html } = renderAdminAccessEmail({ ...access, when: `${when} (hora de Lisboa)` });
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: process.env.NOTIFY_EMAIL_FROM || 'Apostolado de Garabandal <no-reply@apostoladodegarabandal.com>',
    to: [email], subject, html,
  }, { idempotencyKey: 'admin-access-' + access.id });
  if (error) throw new Error('delivery');
}

export async function recordAccess(user: Admin, access: Access) {
  const { id, device, place, mfa } = access;
  const db = supabaseServer;
  if (!db || alertMode() === 'local') return;
  const enabled = alertMode() === 'enabled';
  const details = { device, place, mfa, alert: enabled ? 'pending' : 'unavailable' };
  const { data, error } = await db.from('admin_audit_logs').upsert({
    id, action, admin_email: user.email.toLowerCase(), details,
  }, { onConflict: 'id', ignoreDuplicates: true }).select('created_at').maybeSingle();
  if (error) throw new Error('audit');
  if (!data || !enabled) return;
  let alert: Delivery = 'sent';
  try {
    await notify(user.email, access, data.created_at);
  } catch {
    alert = 'failed';
    console.error('Admin access notification failed');
  }
  const update = await db.from('admin_audit_logs').update({ details: { ...details, alert } }).eq('id', id).eq('action', action);
  if (update.error) throw new Error('audit status');
}

export type RecentAccess = { at: string; device: string; place: string | null; mfa: boolean; alert: Delivery; current: boolean };

export async function recentAccess(user: Admin, currentId: string | null): Promise<RecentAccess[] | null> {
  if (!supabaseServer) return null;
  const { data, error } = await supabaseServer.from('admin_audit_logs')
    .select('id, created_at, details').eq('admin_email', user.email.toLowerCase())
    .eq('action', action).order('created_at', { ascending: false }).limit(10);
  if (error) return null;
  return data.map(row => ({
    at: row.created_at, device: String(row.details?.device ?? ''), place: (row.details?.place as string | null) ?? null, mfa: row.details?.mfa === true,
    alert: row.details?.alert as Delivery, current: row.id === currentId,
  }));
}
