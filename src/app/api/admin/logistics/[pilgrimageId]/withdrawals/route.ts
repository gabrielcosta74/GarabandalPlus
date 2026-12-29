import { makeLogisticsCrud } from '../../../../../../lib/logistics-crud';

/** Quem desistiu depois de pagar. Regista o que ficou; não devolve dinheiro. */
export const dynamic = 'force-dynamic';

const amount = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const crud = makeLogisticsCrud({
    table: 'pilgrimage_withdrawals',
    fields: ['name', 'people', 'paid_amount', 'refunded_amount', 'left_on', 'notes', 'booking_id'],
    validate: { paid_amount: amount, refunded_amount: amount },
    requiredOnCreate: ['name', 'paid_amount'],
});

export const POST = crud.POST;
export const PATCH = crud.PATCH;
export const DELETE = crud.DELETE;
