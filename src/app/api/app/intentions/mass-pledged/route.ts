import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '../../../../../lib/auth-utils';
import { notifyMassPledge } from '../../../../../lib/intention-notifications';
import { supabaseServer } from '../../../../../lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A app chama isto depois de um padre verificado prometer rezar por um pedido na
 * Missa. Só avisa se a promessa deste padre existir mesmo na base de dados: não é
 * possível usar esta rota para mandar pushes a alguém.
 */
export async function POST(request: Request) {
    if (!supabaseServer) {
        return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null) as { intentionId?: unknown } | null;
    const intentionId = typeof body?.intentionId === 'string' ? body.intentionId : '';
    if (!UUID.test(intentionId)) {
        return NextResponse.json({ error: 'Invalid intention' }, { status: 400 });
    }

    const { data: pledge } = await supabaseServer
        .from('mass_prayer_pledges')
        .select('intention_id')
        .eq('intention_id', intentionId)
        .eq('priest_id', user.id)
        .maybeSingle();
    if (!pledge) {
        return NextResponse.json({ error: 'Pledge not found' }, { status: 404 });
    }

    const outcome = await notifyMassPledge(supabaseServer, intentionId, user.id);
    return NextResponse.json({ ok: true, outcome });
}
