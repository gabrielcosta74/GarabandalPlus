import 'server-only';

import { db } from './server';

const BATCH = 100;

/**
 * Pilgrimage payments that already belong to a bank movement. A movement may
 * hold the payment itself or only the number of its FR (closed with the number,
 * or imported from the admin's Excel): both mean the payment is used.
 */
export async function findTakenPilgrimagePayments(paymentIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(paymentIds)];
  const taken = new Set<string>();
  for (let start = 0; start < ids.length; start += BATCH) {
    const batch = ids.slice(start, start + BATCH);
    const [direct, documents] = await Promise.all([
      db().from('bank_transaction_links').select('target_id')
        .eq('target_type', 'pilgrimage_payment').in('target_id', batch),
      db().from('factpt_documents').select('source_id, factpt_number')
        .eq('environment', 'production').eq('source_table', 'pilgrimage_payments').in('source_id', batch),
    ]);
    if (direct.error) throw direct.error;
    if (documents.error) throw documents.error;
    (direct.data || []).forEach(link => taken.add(String(link.target_id)));

    const paymentByNumber = new Map((documents.data || [])
      .filter(document => document.factpt_number)
      .map(document => [String(document.factpt_number), String(document.source_id)]));
    if (!paymentByNumber.size) continue;
    const { data: byNumber, error } = await db().from('bank_transaction_links').select('target_id')
      .eq('target_type', 'factpt_document').in('target_id', [...paymentByNumber.keys()]);
    if (error) throw error;
    (byNumber || []).forEach(link => {
      const paymentId = paymentByNumber.get(String(link.target_id));
      if (paymentId) taken.add(paymentId);
    });
  }
  return taken;
}
