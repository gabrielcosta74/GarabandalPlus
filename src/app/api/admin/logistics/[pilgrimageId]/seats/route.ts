import { NextResponse } from 'next/server';

import { guardAdmin, makeLogisticsCrud } from '../../../../../../lib/logistics-crud';
import { countNewGuest, removeGuest } from '../../../../../../lib/pilgrimage-guests';
import { supabaseServer } from '../../../../../../lib/supabase';

/** Cortesias (padre, motorista, organização) e lugares guardados. */
export const dynamic = 'force-dynamic';

const crud = makeLogisticsCrud({
    table: 'pilgrimage_seats',
    fields: [
        'kind', 'full_name', 'role', 'room_type', 'amount_due',
        'hold_until', 'hold_reason', 'notes', 'display_order',
    ],
    validate: {
        kind: (v) => ['courtesy', 'held'].includes(String(v)),
    },
    requiredOnCreate: ['kind', 'full_name'],
});

type Context = { params: Promise<{ pilgrimageId: string }> };

/** Quem entra aqui vai na viagem sem inscrição, por isso ocupa um lugar no site. */
export async function POST(req: Request, context: Context) {
    const response = await crud.POST(req, context);
    if (!response.ok) return response;

    const { pilgrimageId } = await context.params;
    try {
        await countNewGuest(supabaseServer!, pilgrimageId);
    } catch (error) {
        // A pessoa já ficou gravada: um erro aqui faria criá-la outra vez.
        console.error('Lugar criado sem acertar as vagas:', error);
        return NextResponse.json({ ...(await response.json()), seat_not_counted: true });
    }
    return response;
}

export const PATCH = crud.PATCH;

export async function DELETE(req: Request, { params }: Context) {
    const denied = await guardAdmin(req);
    if (denied) return denied;

    const { pilgrimageId } = await params;
    const id = new URL(req.url).searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Falta o id.' }, { status: 400 });

    try {
        await removeGuest(supabaseServer!, pilgrimageId, id);
    } catch (error) {
        console.error('Lugar por apagar ou vagas por acertar:', error);
        return NextResponse.json({ error: 'Não foi possível apagar o lugar. Tente outra vez.' }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
}
