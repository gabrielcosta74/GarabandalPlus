import { db } from './server';
import { SPLIT_SOURCE_TABLE, partState, splitPartsOf, type SplitPart } from './split';

const SOURCES: Record<string, { table: string; category: string }> = {
  donation: { table: 'donations', category: 'doacao' },
  pilgrimage_payment: { table: 'pilgrimage_payments', category: 'peregrinacao' },
};

/**
 * The admin already decided when they issued the FR or chose the booking, so
 * asking them to approve the same movement again would be a step with no
 * meaning. Marked movements close by themselves once their FR exists.
 */
export async function closeWhenInvoiced(movementId: string) {
  const { data, error } = await db().from('bank_transactions').select('raw').eq('id', movementId).maybeSingle();
  if (error) throw error;
  const { error: saveError } = await db().from('bank_transactions')
    .update({ raw: { ...(data?.raw || {}), close_when_invoiced: true } }).eq('id', movementId);
  if (saveError) throw saveError;
}

/** Reopening is a decision to look again: the movement must not close by itself. */
export async function stopClosingWhenInvoiced(movementId: string) {
  const { data, error } = await db().from('bank_transactions').select('raw').eq('id', movementId).maybeSingle();
  if (error) throw error;
  if (!data?.raw?.close_when_invoiced) return;
  const raw = { ...data.raw };
  delete raw.close_when_invoiced;
  const { error: saveError } = await db().from('bank_transactions').update({ raw }).eq('id', movementId);
  if (saveError) throw saveError;
}

/** A split movement waits for the FR of every part. */
async function closeSplitWhenInvoiced(movement: { id: string; reviewed_by: string | null }, parts: SplitPart[]): Promise<boolean> {
  for (const part of parts) {
    const { data: document, error } = await db().from('factpt_documents')
      .select('factpt_number, status').eq('environment', 'production')
      .eq('source_table', SPLIT_SOURCE_TABLE[part.kind]).eq('source_id', part.targetId).maybeSingle();
    if (error) throw error;
    if (partState(document).state !== 'issued') return false;
  }
  const { error } = await db().rpc('ledger_approve_split_movement', {
    p_transaction_id: movement.id, p_actor: movement.reviewed_by || 'sistema',
  });
  if (error) {
    // One movement to review must never stop the others from closing.
    console.error('Contabilidade: movimento dividido por rever', movement.id, error.message);
    return false;
  }
  return true;
}

type MarkedMovement = { id: string; raw: Record<string, unknown> | null; reviewed_by: string | null };

/** False while the movement has to wait (no payment linked, or its FR is not out yet). */
async function closeOne(movement: MarkedMovement): Promise<boolean> {
  const { data: links, error: linksError } = await db().from('bank_transaction_links')
    .select('target_type, target_id, amount').eq('bank_transaction_id', movement.id)
    .in('target_type', [...Object.keys(SOURCES), 'quota']);
  if (linksError) throw linksError;
  const parts = splitPartsOf(links || []);
  if (parts) return closeSplitWhenInvoiced(movement, parts);
  const link = links?.[0];
  const source = link ? SOURCES[link.target_type] : null;
  if (!link || !source) return false;

  const { data: document, error: documentError } = await db().from('factpt_documents')
    .select('factpt_number, status').eq('environment', 'production')
    .eq('source_table', source.table).eq('source_id', link.target_id).maybeSingle();
  if (documentError) throw documentError;
  if (!document?.factpt_number || !['issued', 'email_failed'].includes(document.status)) return false;

  const { error: approveError } = await db().rpc('ledger_approve_movement', {
    p_transaction_id: movement.id,
    p_category_code: source.category,
    p_invoice_ref: document.factpt_number,
    p_invoice_method: 'rule',
    p_actor: movement.reviewed_by || 'sistema',
  });
  if (approveError) throw approveError;

  const raw = { ...(movement.raw || {}) };
  delete raw.close_when_invoiced;
  const { error: saveError } = await db().from('bank_transactions').update({ raw }).eq('id', movement.id);
  if (saveError) throw saveError;
  return true;
}

export async function closeInvoicedMovements(onlyId?: string): Promise<{ closed: number }> {
  let query = db().from('bank_transactions').select('id, raw, reviewed_by')
    .eq('status', 'suggested').eq('raw->>close_when_invoiced', 'true');
  if (onlyId) query = query.eq('id', onlyId);
  const { data: movements, error } = await query;
  if (error) throw error;

  let closed = 0;
  for (const movement of movements || []) {
    try {
      if (await closeOne(movement)) closed += 1;
    } catch (cause) {
      // One movement to review must never stop the others from closing.
      console.error('Contabilidade: movimento por fechar', movement.id, cause);
    }
  }
  return { closed };
}
