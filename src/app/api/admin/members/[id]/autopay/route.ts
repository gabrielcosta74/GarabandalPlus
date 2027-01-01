import { NextResponse } from 'next/server';
import { verifyAdmin } from '../../../../../../lib/admin-auth';
import { logAdminAction } from '../../../../../../lib/admin-logger';
import { stopQuotaAutopay } from '../../../../../../lib/reduniq/quota-autopay';
import { supabaseServer } from '../../../../../../lib/supabase';

export const runtime = 'nodejs';

/** Desligar a renovação automática a pedido da pessoa. Ligar, só ela: é o cartão dela. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { authorized, user, error } = await verifyAdmin(request);
  if (!authorized || !user) return NextResponse.json({ error: error || 'Unauthorized' }, { status: 401 });
  if (!supabaseServer) return NextResponse.json({ error: 'Server Config Error' }, { status: 500 });
  const { id } = await params;
  try {
    const done = await stopQuotaAutopay(supabaseServer, id, 'admin');
    await logAdminAction(user.email, 'STOP_QUOTA_AUTOPAY', { confirmed: done }, id);
    return NextResponse.json({ ok: true, stopping: !done });
  } catch (problem) {
    console.error('[admin/members/autopay]', id, problem);
    return NextResponse.json({ error: 'Não foi possível desligar. Tenta outra vez.' }, { status: 500 });
  }
}
