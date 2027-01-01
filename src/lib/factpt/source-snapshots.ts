import type { SupabaseClient } from '@supabase/supabase-js';

import { seriesCode } from './series';
import type { FactPtBlockingReason, FactPtSeriesCode } from './types';

type SupabaseServiceClient = Pick<SupabaseClient, 'from' | 'auth'>;

export type FactPtSourceType = 'quota' | 'store' | 'donation' | 'pilgrimage';
export type FactPtCredentialAlias = 'Q' | 'L' | 'D';
export type FactPtItemType = 'product' | 'service' | 'other';

export type FactPtSourceCustomer = {
  userId: string | null;
  name: string;
  email: string;
  nif: string | null;
  address: string | null;
  zip: string | null;
  city: string | null;
  country: string | null;
  phone: string | null;
};

export type FactPtSourceItem = {
  reference: string;
  description: string;
  price: number;
  quantity: number;
  discount?: number;
  taxRate: number;
  type: FactPtItemType;
};

export type FactPtSourceSnapshot = {
  sourceType: FactPtSourceType;
  sourceTable: string;
  sourceId: string;
  sourceReference: string;
  credentialAlias: FactPtCredentialAlias;
  seriesCode: FactPtSeriesCode;
  amount: number;
  currency: string;
  paymentMethod: string;
  paymentDate: string;
  customer: FactPtSourceCustomer;
  items: FactPtSourceItem[];
  comments: string | null;
  language: 'pt' | 'en';
  emailSourceLabel?: string;
  genericConsumer?: boolean;
  blockingReason?: FactPtBlockingReason;
  blockingFields?: string[];
};

const clean = (value: unknown): string | null => {
  const result = typeof value === 'string' ? value.trim() : '';
  return result || null;
};

const normalizeNif = (value: unknown): string | null => {
  const result = String(value || '').replace(/\D/g, '');
  return result || null;
};

const requireEmail = (value: unknown, sourceType: FactPtSourceType): string => {
  const email = clean(value)?.toLowerCase() || '';
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || email === 'anonimo@garabandal.pt'
    || email.endsWith('@chat.local')
  ) {
    throw new Error(`Email real obrigatório para faturar ${sourceType}.`);
  }
  return email;
};

const requirePositiveAmount = (value: unknown, sourceType: FactPtSourceType): number => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Montante inválido para faturar ${sourceType}.`);
  }
  return Math.round(amount * 100) / 100;
};

const toPaymentDate = (...values: unknown[]): string => {
  for (const value of values) {
    if (!value) continue;
    const date = new Date(String(value));
    if (!Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
};

/**
 * The day a bank transfer was received, which decides the year of its FR.
 * Approving it only says when an admin looked at it. Without a bank movement,
 * a transfer registered in an earlier year and approved now counts as money of
 * that year: the FR is held for the admin instead of going out in the new series.
 */
const transferPaymentDate = async (
  supabase: SupabaseServiceClient,
  targetType: 'donation' | 'pilgrimage_payment',
  targetId: string,
  method: unknown,
  createdAt: unknown,
  approvedOn: string,
): Promise<string> => {
  if (!['bank_transfer', 'transfer'].includes(String(method || '').trim().toLowerCase())) return approvedOn;
  const { data: links, error } = await supabase
    .from('bank_transaction_links')
    .select('bank_transaction_id')
    .eq('target_type', targetType)
    .eq('target_id', targetId);
  if (error) throw error;
  const ids = (links || []).map((link: { bank_transaction_id: string }) => link.bank_transaction_id);
  if (ids.length) {
    const { data: movements, error: movementError } = await supabase
      .from('bank_transactions')
      .select('booking_date')
      .in('id', ids);
    if (movementError) throw movementError;
    const received = (movements || []).map((movement: { booking_date: string }) => movement.booking_date).filter(Boolean).sort().at(-1);
    if (received) return toPaymentDate(received);
  }
  const registeredOn = createdAt ? toPaymentDate(createdAt) : approvedOn;
  return registeredOn.slice(0, 4) < approvedOn.slice(0, 4) ? registeredOn : approvedOn;
};

const FACTPT_DONATION_ITEM_REFERENCE = 'AAG-003';
const FACTPT_DONATION_ITEM_DESCRIPTION =
  'Doação - Associação do Apostolado de Garabandal';

/** The FACT.pt article used on every quota FR issued by hand (FR 2026Q/146). */
const FACTPT_QUOTA_ITEM_REFERENCE = 'AAG-001';
const FACTPT_QUOTA_ITEM_DESCRIPTION =
  'Pagamento quota anual - Membro Associado do Apostolado de Garabandal';

const quotaComments = (year: string) =>
  `Pagamento da quota relativo ao ano de ${year}\nMembership Payment ${year}`;

/**
 * The FACT.pt article and VAT rate of each store product, copied from the FRs
 * issued by hand (2026L/26, 2026L/30: book at 6 %; 2026L/27: digital diary at
 * 23 %). The store does not record either, so a product missing here stops
 * its order before anything reaches FACT.pt.
 */
export const FACTPT_STORE_ARTICLES: Record<
  string,
  { reference: string; taxRate: number }
> = {
  '200000048': { reference: 'AAG-004', taxRate: 6 },
  '978-989-33-8094--9': { reference: 'AAG-005', taxRate: 23 },
};

const paymentKindFromNotes = (notes: unknown): string => {
  const match = /Tipo:\s*([a-z_]+)/i.exec(String(notes || ''));
  switch (match?.[1]?.toLowerCase()) {
    case 'deposit': return 'Sinal';
    case 'full': return 'Pagamento total';
    case 'installment': return 'Prestação';
    case 'balance': return 'Valor restante';
    default: return 'Prestação';
  }
};

export const chargedAmountFromNotes = (notes: unknown): number | null => {
  const match = /Total cobrado:\s*([\d.,]+)/i.exec(String(notes || ''));
  if (!match) return null;
  const value = Number(
    match[1].replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'),
  );
  return Number.isFinite(value) && value > 0
    ? Math.round(value * 100) / 100
    : null;
};

const fiscalPilgrimagePaymentMethod = (
  method: unknown,
  notes: unknown,
): string => {
  const normalizedMethod = clean(method)?.toLowerCase() || '';
  const normalizedNotes = String(notes || '').trim().toLowerCase();
  if (
    ['bank_transfer', 'transfer'].includes(normalizedMethod)
    && normalizedNotes === 'por pix'
  ) {
    return 'pix';
  }
  return normalizedMethod || 'reduniq';
};

const fiscalPilgrimageTitle = (value: unknown): string => {
  const title = clean(value) || 'Peregrinação';
  return title
    .replace(/^\[TESTE PRIVADO FACT\.pt\]\s*/i, '')
    .trim() || 'Peregrinação';
};

const loadMember = async (supabase: SupabaseServiceClient, userId: string | null) => {
  if (!userId) return null;
  const { data, error } = await supabase
    .from('membros')
    .select('id, nome, email, nif, address, postal_code, city, country, telefone')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
};

const loadAuthEmail = async (supabase: SupabaseServiceClient, userId: string | null) => {
  if (!userId) return null;
  const { data, error } = await supabase.auth.admin.getUserById(userId);
  if (error) throw error;
  return data?.user?.email || null;
};

const loadDonationSnapshot = async (
  supabase: SupabaseServiceClient,
  sourceId: string,
): Promise<FactPtSourceSnapshot> => {
  const { data: donation, error } = await supabase
    .from('donations')
    .select('*')
    .eq('id', sourceId)
    .maybeSingle();
  if (error) throw error;
  if (!donation) throw new Error('Donativo não encontrado.');

  const metadata = donation.metadata && typeof donation.metadata === 'object'
    ? donation.metadata
    : {};
  const taxIdRequested =
    metadata.taxIdRequested === true
    || donation.receipt_required === true;
  const amount = requirePositiveAmount(
    typeof donation.amount_cents === 'number' ? donation.amount_cents / 100 : donation.amount,
    'donation',
  );
  const genericConsumer = metadata.factpt_generic_consumer === true;
  const email = genericConsumer ? '' : requireEmail(donation.donor_email, 'donation');

  return {
    sourceType: 'donation',
    sourceTable: 'donations',
    sourceId,
    sourceReference: clean(donation.external_reference) || `DON-${sourceId.slice(0, 8)}`,
    credentialAlias: 'D',
    seriesCode: seriesCode('D'),
    amount,
    currency: clean(donation.currency) || 'EUR',
    paymentMethod: clean(metadata.reduniq_method)
      || clean(metadata.payment_option_id)
      || clean(metadata.paymentMethod)
      || clean(donation.method)
      || 'reduniq',
    paymentDate: await transferPaymentDate(
      supabase, 'donation', sourceId, donation.method, donation.created_at,
      toPaymentDate(donation.confirmed_at, donation.updated_at, donation.created_at),
    ),
    customer: {
      userId: clean(donation.user_id),
      name: genericConsumer ? 'Consumidor final' : clean(donation.donor_name) || 'Doador',
      email,
      nif: taxIdRequested ? normalizeNif(donation.donor_nif) : null,
      address: clean(donation.donor_address),
      zip: clean(donation.donor_zip),
      city: clean(donation.donor_city),
      country: clean(donation.donor_country),
      phone: clean(donation.donor_phone),
    },
    items: [{
      reference: FACTPT_DONATION_ITEM_REFERENCE,
      description: FACTPT_DONATION_ITEM_DESCRIPTION,
      price: amount,
      quantity: 1,
      taxRate: 0,
      type: 'other',
    }],
    comments: 'Doação sem contrapartidas',
    language: metadata.locale === 'en' ? 'en' : 'pt',
    emailSourceLabel: FACTPT_DONATION_ITEM_DESCRIPTION,
    ...(genericConsumer ? { genericConsumer: true } : {}),
  };
};

const loadQuotaSnapshot = async (
  supabase: SupabaseServiceClient,
  sourceId: string,
  requestedType: FactPtSourceType,
): Promise<FactPtSourceSnapshot> => {
  const { data: payment, error } = await supabase
    .from('pagamentos_quotas')
    .select('*')
    .eq('id', sourceId)
    .maybeSingle();
  if (error) throw error;
  if (!payment) throw new Error('Pagamento de quota não encontrado.');

  const sourceType: FactPtSourceType = requestedType === 'donation'
    || String(payment.notes || '').includes('[TYPE:DONATION]')
    ? 'donation'
    : 'quota';
  const userId = clean(payment.user_id);
  const member = await loadMember(supabase, userId);
  const authEmail = await loadAuthEmail(supabase, userId);
  const amount = requirePositiveAmount(payment.valor, sourceType);
  const paidYear = String(payment.data_pagamento || payment.created_at || '').slice(0, 4);
  // A fee paid ahead (December, for the next year) says which year it covers.
  const feeYear = String(payment.quota_year || '');
  const year = [feeYear, paidYear].find((value) => /^\d{4}$/.test(value))
    || String(new Date().getFullYear());
  const isDonation = sourceType === 'donation';
  // A billing identity confirmed at checkout wins over the member profile.
  // The columns exist but no checkout fills them yet.
  const hasBillingSnapshot = Boolean(
    clean(payment.billing_name)
    || clean(payment.billing_email)
    || clean(payment.billing_address)
    || clean(payment.billing_postal_code)
    || clean(payment.billing_city)
    || clean(payment.billing_country),
  );
  const pick = (billing: unknown, profile: unknown) =>
    hasBillingSnapshot ? clean(billing) : clean(profile);

  return {
    sourceType,
    sourceTable: 'pagamentos_quotas',
    sourceId,
    sourceReference: clean(payment.external_reference)
      || `${isDonation ? 'DON' : 'QUOTA'}-${sourceId.slice(0, 8)}`,
    credentialAlias: isDonation ? 'D' : 'Q',
    seriesCode: seriesCode(isDonation ? 'D' : 'Q'),
    amount,
    currency: 'EUR',
    paymentMethod: clean(payment.metodo_pagamento) || 'reduniq',
    paymentDate: toPaymentDate(payment.data_pagamento, payment.created_at),
    customer: {
      userId,
      name: pick(payment.billing_name, member?.nome) || 'Membro',
      email: requireEmail(
        hasBillingSnapshot ? payment.billing_email : member?.email || authEmail,
        sourceType,
      ),
      nif: hasBillingSnapshot
        ? (payment.billing_tax_id_requested === true ? normalizeNif(payment.billing_nif) : null)
        : normalizeNif(member?.nif),
      address: pick(payment.billing_address, member?.address),
      zip: pick(payment.billing_postal_code, member?.postal_code),
      city: pick(payment.billing_city, member?.city),
      country: pick(payment.billing_country, member?.country),
      phone: clean(member?.telefone),
    },
    items: [isDonation
      ? {
          reference: FACTPT_DONATION_ITEM_REFERENCE,
          description: FACTPT_DONATION_ITEM_DESCRIPTION,
          price: amount,
          quantity: 1,
          taxRate: 0,
          type: 'other',
        }
      : {
          reference: FACTPT_QUOTA_ITEM_REFERENCE,
          description: FACTPT_QUOTA_ITEM_DESCRIPTION,
          price: amount,
          quantity: 1,
          taxRate: 0,
          type: 'service',
        }],
    comments: isDonation ? 'Doação sem contrapartidas' : quotaComments(year),
    language: String(payment.notes || '').includes('[locale:en]') ? 'en' : 'pt',
    emailSourceLabel: isDonation
      ? FACTPT_DONATION_ITEM_DESCRIPTION
      : `Quota anual de membro ${year}`,
  };
};

const loadStoreSnapshot = async (
  supabase: SupabaseServiceClient,
  sourceId: string,
): Promise<FactPtSourceSnapshot> => {
  const { data: order, error } = await supabase
    .from('store_orders')
    .select('*')
    .eq('id', sourceId)
    .maybeSingle();
  if (error) throw error;
  if (!order) throw new Error('Encomenda não encontrada.');

  const { data: rows, error: itemError } = await supabase
    .from('store_order_items')
    .select('product_id, sku, name, qty, unit_price, total_price, tax_rate, item_type')
    .eq('order_ref', order.order_ref);
  if (itemError) throw itemError;
  if (!rows?.length) throw new Error('Encomenda sem linhas para faturar.');

  const productIds = rows.map((row) => row.product_id).filter(Boolean);
  const { data: products, error: productError } = productIds.length
    ? await supabase
      .from('store_products')
      .select('product_id, sku, is_physical')
      .in('product_id', productIds)
    : { data: [], error: null };
  if (productError) throw productError;
  const productMap = new Map(
    (products || []).map((product) => [String(product.product_id), product]),
  );

  const unmappedProducts: string[] = [];
  const items: FactPtSourceItem[] = rows.map((row) => {
    const product = productMap.get(String(row.product_id));
    const isPhysical = row.item_type
      ? row.item_type === 'product'
      : product?.is_physical !== false;
    const article = FACTPT_STORE_ARTICLES[String(row.product_id)]
      || FACTPT_STORE_ARTICLES[String(clean(row.sku) || clean(product?.sku) || '')];
    if (!article) unmappedProducts.push(String(row.product_id));
    return {
      reference: article?.reference || `PROD-${String(row.product_id).slice(0, 12)}`,
      description: clean(row.name) || 'Produto',
      // The price actually charged, VAT included (member discount already
      // applied), exactly as the FRs issued by hand print it.
      price: Number(row.unit_price || 0),
      quantity: Number(row.qty || 1),
      taxRate: article?.taxRate ?? Number.NaN,
      type: isPhysical ? 'product' : 'service',
    };
  });

  // Shipping follows the VAT rate of the goods it carries. With goods at
  // different rates there is no single right answer, so a person decides.
  const shippingCost = Number(order.shipping_cost || 0);
  const goodsRates = new Set(
    items.filter((item) => Number.isFinite(item.taxRate)).map((item) => item.taxRate),
  );
  const recordedShippingRate = Number(order.shipping_tax_rate);
  const shippingTaxRate = order.shipping_tax_rate !== null
    && order.shipping_tax_rate !== undefined
    && Number.isFinite(recordedShippingRate)
    ? recordedShippingRate
    : goodsRates.size === 1 ? [...goodsRates][0] : Number.NaN;
  if (shippingCost > 0) {
    items.push({
      reference: 'PORTES',
      description: 'Portes de envio',
      price: shippingCost,
      quantity: 1,
      taxRate: Number.isFinite(shippingTaxRate) ? shippingTaxRate : 0,
      type: 'service',
    });
  }

  const amount = requirePositiveAmount(order.total_amount, 'store');
  const gross = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discountValue = Math.max(0, gross - amount);
  if (discountValue > 0 && gross > 0) {
    const discountPercent = Math.min(100, (discountValue / gross) * 100);
    items.forEach((item) => {
      item.discount = discountPercent;
    });
  }

  const storeCreditsUsed = Number(order.store_credits_used || 0);
  const orderRef = clean(order.order_ref) || `SHOP-${sourceId.slice(0, 8)}`;
  const block: Pick<FactPtSourceSnapshot, 'blockingReason' | 'blockingFields'> =
    unmappedProducts.length > 0
      ? {
          blockingReason: 'unmapped_store_product',
          blockingFields: unmappedProducts.map((id) => `store_products.${id}`),
        }
      : storeCreditsUsed > 0
        ? {
            blockingReason: 'store_credits_policy_unconfirmed',
            blockingFields: ['store_orders.store_credits_used'],
          }
        : shippingCost > 0 && !Number.isFinite(shippingTaxRate)
          ? {
              blockingReason: 'ambiguous_shipping_tax',
              blockingFields: ['store_orders.shipping_tax_rate'],
            }
          : {};

  return {
    sourceType: 'store',
    sourceTable: 'store_orders',
    sourceId,
    sourceReference: orderRef,
    credentialAlias: 'L',
    seriesCode: seriesCode('L'),
    amount,
    currency: clean(order.currency) || 'EUR',
    paymentMethod: clean(order.payment_method) || clean(order.payment_provider) || 'reduniq',
    paymentDate: toPaymentDate(order.paid_at, order.claimed_at, order.created_at),
    customer: {
      userId: clean(order.buyer_user_id),
      name: clean(order.buyer_name) || 'Cliente da loja',
      email: requireEmail(order.buyer_email, 'store'),
      nif: normalizeNif(order.buyer_nif),
      address: clean(order.billing_address) || clean(order.shipping_address1),
      zip: clean(order.billing_postal_code) || clean(order.shipping_postal_code),
      city: clean(order.billing_city) || clean(order.shipping_city),
      country: clean(order.billing_country) || clean(order.shipping_country),
      phone: clean(order.buyer_phone),
    },
    // An unmapped item has no VAT rate yet; give it a placeholder so the
    // snapshot stays valid while the block keeps it away from FACT.pt.
    items: block.blockingReason
      ? items.map((item) => ({
          ...item,
          taxRate: Number.isFinite(item.taxRate) ? item.taxRate : 0,
        }))
      : items,
    comments: null,
    language: clean(order.locale) === 'en' ? 'en' : 'pt',
    ...block,
  };
};

/** How the fiscal customer of a pilgrimage payment was found. */
export type PilgrimageHolderBasis = 'payment' | 'account' | 'pilgrim' | 'none';

/**
 * The fiscal customer of a pilgrimage payment, exactly as the FR will carry
 * it. A payment with billing data typed at checkout uses that; otherwise the
 * booking account holder (member profile, else their own pilgrim record).
 */
const resolvePilgrimageCustomer = async (
  supabase: SupabaseServiceClient,
  booking: { id: string; user_id: string | null },
  payment: Record<string, unknown> | null,
): Promise<{ customer: FactPtSourceCustomer; basis: PilgrimageHolderBasis }> => {
  payment = payment || {};
  // The booking account holder is always the fiscal customer and email recipient.
  const accountHolderId = clean(booking.user_id);
  const member = await loadMember(supabase, accountHolderId);
  const authEmail = await loadAuthEmail(supabase, accountHolderId);

  const { data: pilgrims, error: pilgrimError } = await supabase
    .from('pilgrims')
    .select('full_name, email, phone, cpf_nif, address, postal_code, city, country, created_at')
    .eq('booking_id', booking.id)
    .order('created_at', { ascending: true });
  if (pilgrimError) throw pilgrimError;

  const currentHolderEmail = requireEmail(
    authEmail || member?.email,
    'pilgrimage',
  );
  const accountPilgrim = (pilgrims || []).find(
    (pilgrim) => clean(pilgrim.email)?.toLowerCase() === currentHolderEmail,
  ) || null;
  const hasBillingSnapshot = Boolean(
    clean(payment.billing_name)
    || clean(payment.billing_email)
    || clean(payment.billing_address)
    || clean(payment.billing_postal_code)
    || clean(payment.billing_city)
    || clean(payment.billing_country),
  );
  const holderEmail = hasBillingSnapshot
    ? requireEmail(payment.billing_email, 'pilgrimage')
    : currentHolderEmail;
  const basis: PilgrimageHolderBasis = hasBillingSnapshot
    ? 'payment'
    : clean(member?.nome) ? 'account' : clean(accountPilgrim?.full_name) ? 'pilgrim' : 'none';
  return {
    basis,
    customer: {
      userId: accountHolderId,
      name: hasBillingSnapshot
        ? clean(payment.billing_name) || 'Responsável da reserva'
        : clean(member?.nome) || clean(accountPilgrim?.full_name) || 'Responsável da reserva',
      email: holderEmail,
      nif: hasBillingSnapshot
        ? (
            payment.billing_tax_id_requested
              ? normalizeNif(payment.billing_nif)
              : null
          )
        : normalizeNif(member?.nif) || normalizeNif(accountPilgrim?.cpf_nif),
      address: hasBillingSnapshot
        ? clean(payment.billing_address)
        : clean(member?.address) || clean(accountPilgrim?.address),
      zip: hasBillingSnapshot
        ? clean(payment.billing_postal_code)
        : clean(member?.postal_code) || clean(accountPilgrim?.postal_code),
      city: hasBillingSnapshot
        ? clean(payment.billing_city)
        : clean(member?.city) || clean(accountPilgrim?.city),
      country: hasBillingSnapshot
        ? clean(payment.billing_country)
        : clean(member?.country) || clean(accountPilgrim?.country),
      phone: clean(member?.telefone) || clean(accountPilgrim?.phone),
    },
  };
};

/**
 * Read only: who the FR of a new (or chosen pending) payment of this booking
 * would go to, or why it cannot be issued. Same rules as the FR itself.
 */
export const previewPilgrimageCustomer = async (
  supabase: SupabaseServiceClient,
  bookingId: string,
  paymentId: string | null,
): Promise<{ customer: FactPtSourceCustomer | null; basis: PilgrimageHolderBasis; problem: string | null }> => {
  const { data: booking, error: bookingError } = await supabase
    .from('bookings').select('id, user_id').eq('id', bookingId).maybeSingle();
  if (bookingError) throw bookingError;
  if (!booking) return { customer: null, basis: 'none', problem: 'Reserva não encontrada.' };
  let payment: Record<string, unknown> | null = null;
  if (paymentId) {
    const { data, error } = await supabase
      .from('pilgrimage_payments').select('*').eq('id', paymentId).eq('booking_id', bookingId).maybeSingle();
    if (error) throw error;
    payment = data;
  }
  try {
    const { customer, basis } = await resolvePilgrimageCustomer(supabase, booking, payment);
    if (basis === 'none') {
      return { customer, basis, problem: 'A conta da reserva não tem nome no perfil e nenhum peregrino usa o email da conta.' };
    }
    return { customer, basis, problem: null };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    return {
      customer: null,
      basis: 'none',
      problem: /Email real/.test(message)
        ? (payment && Object.keys(payment).some(key => key.startsWith('billing_') && clean(payment?.[key]))
          ? 'Os dados de faturação deste pagamento não têm um email válido.'
          : 'A conta que fez a reserva não tem um email válido. A FR é enviada para esse email.')
        : message,
    };
  }
};

const loadPilgrimageSnapshot = async (
  supabase: SupabaseServiceClient,
  sourceId: string,
): Promise<FactPtSourceSnapshot> => {
  const { data: payment, error } = await supabase
    .from('pilgrimage_payments')
    .select('*')
    .eq('id', sourceId)
    .maybeSingle();
  if (error) throw error;
  if (!payment) throw new Error('Pagamento de peregrinação não encontrado.');

  const { data: booking, error: bookingError } = await supabase
    .from('bookings')
    .select('id, user_id, pilgrimage_id, notes, pilgrimages(title, start_date)')
    .eq('id', payment.booking_id)
    .maybeSingle();
  if (bookingError) throw bookingError;
  if (!booking) throw new Error('Reserva da peregrinação não encontrada.');

  const { customer } = await resolvePilgrimageCustomer(supabase, booking, payment);
  const trip = Array.isArray(booking.pilgrimages)
    ? booking.pilgrimages[0]
    : booking.pilgrimages;
  // The private-pilot marker is an internal access-control detail and must
  // never be printed on the official fiscal document.
  const tripTitle = fiscalPilgrimageTitle(trip?.title);
  const kind = paymentKindFromNotes(payment.notes);
  // `amount` is only the principal credited to the booking. Reduniq payments
  // invoice the gross amount actually collected from the account holder.
  const paymentMethod = String(payment.method || '').trim().toLowerCase();
  const isReduniq = paymentMethod === 'reduniq'
    || paymentMethod.startsWith('reduniq_');
  const legacyChargedAmount = chargedAmountFromNotes(payment.notes);
  const persistedChargedAmount = Number(payment.charged_amount);
  const baseAmount = Number(payment.amount);
  const amount = requirePositiveAmount(
    isReduniq
      ? (
          legacyChargedAmount && legacyChargedAmount > baseAmount
            ? legacyChargedAmount
            : Number.isFinite(persistedChargedAmount) && persistedChargedAmount > 0
              ? persistedChargedAmount
              : baseAmount
        )
      : baseAmount,
    'pilgrimage',
  );

  return {
    sourceType: 'pilgrimage',
    sourceTable: 'pilgrimage_payments',
    sourceId,
    sourceReference: clean(payment.external_reference) || `PILG-${sourceId.slice(0, 8)}`,
    credentialAlias: 'D',
    seriesCode: seriesCode('D'),
    amount,
    currency: 'EUR',
    paymentMethod: fiscalPilgrimagePaymentMethod(
      payment.method,
      payment.notes,
    ),
    paymentDate: await transferPaymentDate(
      supabase, 'pilgrimage_payment', sourceId, payment.method, payment.created_at,
      toPaymentDate(payment.verified_at, payment.updated_at, payment.created_at),
    ),
    customer,
    items: [{
      reference: FACTPT_DONATION_ITEM_REFERENCE,
      description: FACTPT_DONATION_ITEM_DESCRIPTION,
      price: amount,
      quantity: 1,
      taxRate: 0,
      type: 'other',
    }],
    comments: 'Doação sem contrapartidas',
    language: String(booking.notes || '').includes('[locale:en]') ? 'en' : 'pt',
    emailSourceLabel: `${tripTitle} — ${kind}`,
  };
};

export const loadFactPtSourceSnapshot = async (
  supabase: SupabaseServiceClient,
  sourceType: FactPtSourceType,
  sourceId: string,
  sourceTable?: string,
): Promise<FactPtSourceSnapshot> => {
  switch (sourceType) {
    case 'donation': {
      if (sourceTable === 'pagamentos_quotas') {
        return loadQuotaSnapshot(supabase, sourceId, sourceType);
      }
      if (sourceTable === 'donations') {
        return loadDonationSnapshot(supabase, sourceId);
      }
      const { data } = await supabase
        .from('factpt_documents')
        .select('source_table')
        .eq('source_type', sourceType)
        .eq('source_id', sourceId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      return data?.source_table === 'pagamentos_quotas'
        ? loadQuotaSnapshot(supabase, sourceId, sourceType)
        : loadDonationSnapshot(supabase, sourceId);
    }
    case 'quota':
      return loadQuotaSnapshot(supabase, sourceId, sourceType);
    case 'store':
      return loadStoreSnapshot(supabase, sourceId);
    case 'pilgrimage':
      return loadPilgrimageSnapshot(supabase, sourceId);
  }
};
