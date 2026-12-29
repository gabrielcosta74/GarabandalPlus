import { isIncludes, isPriceSource, isStatus, makeLogisticsCrud } from '../../../../../../lib/logistics-crud';

/** Restaurantes, transporte, voos, museus e extras de uma peregrinação. */
export const dynamic = 'force-dynamic';

const crud = makeLogisticsCrud({
    table: 'pilgrimage_costs',
    fields: [
        'kind', 'supplier', 'location', 'cost_date', 'unit_price', 'pax',
        'discount', 'status', 'paid_amount', 'due_date', 'notes', 'display_order',
        'price_source', 'includes',
    ],
    validate: {
        status: isStatus,
        price_source: isPriceSource,
        includes: isIncludes,
        kind: (v) => ['restaurant', 'transport', 'flight', 'museum', 'other'].includes(String(v)),
    },
    requiredOnCreate: ['kind'],
    agreementColumn: 'cost_id',
});

export const POST = crud.POST;
export const PATCH = crud.PATCH;
export const DELETE = crud.DELETE;
