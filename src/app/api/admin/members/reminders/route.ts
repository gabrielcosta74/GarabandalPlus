import { NextResponse } from 'next/server';
import { verifyAdmin } from '../../../../../lib/admin-auth';
import { logAdminAction } from '../../../../../lib/admin-logger';
import { REMINDER_BATCH } from '../../../../../lib/admin-members/model';
import { MemberError, previewReminder, sendReminders } from '../../../../../lib/admin-members/server';
import { supabaseServer } from '../../../../../lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

/** O email tal como a pessoa o vai receber. Não envia nada. */
export async function GET(req: Request) {
  const { authorized, error } = await verifyAdmin(req);
  if (!authorized) return reply({ error: error || 'Unauthorized' }, 401);
  if (!supabaseServer) return reply({ error: 'Serviço indisponível.' }, 503);
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!UUID.test(id)) return reply({ error: 'Este membro não existe.' }, 404);
  try {
    return reply(await previewReminder(supabaseServer, id));
  } catch (problem) {
    if (problem instanceof MemberError) return reply({ error: problem.message }, problem.status);
    console.error('[admin/members/reminders] preview', problem);
    return reply({ error: 'Não foi possível mostrar o email.' }, 500);
  }
}

/** Envia em grupos pequenos, para a página mostrar o avanço e nenhum pedido ficar a meio. */
export async function POST(req: Request) {
  const { authorized, user, error } = await verifyAdmin(req);
  if (!authorized || !user) return reply({ error: error || 'Unauthorized' }, 401);
  if (!supabaseServer) return reply({ error: 'Serviço indisponível.' }, 503);
  try {
    const { ids } = await req.json();
    if (!Array.isArray(ids) || !ids.length || ids.length > REMINDER_BATCH || !ids.every((id) => typeof id === 'string' && UUID.test(id))) {
      return reply({ error: 'Escolhe pelo menos uma pessoa.' }, 400);
    }
    const results = await sendReminders(supabaseServer, ids);
    await logAdminAction(user.email, 'SEND_QUOTA_REMINDERS', { results });
    return reply({ results });
  } catch (problem) {
    console.error('[admin/members/reminders] send', problem);
    return reply({ error: 'Os lembretes não saíram. Tenta outra vez.' }, 500);
  }
}
