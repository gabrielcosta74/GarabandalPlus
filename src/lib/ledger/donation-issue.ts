import 'server-only';

import { lisbonYear } from '../factpt/series';
import { emissionNotice } from '../factpt/series-store';
import { factptReadClient, mirrorFreshness, loadManualInvoices } from './factpt-mirror';
import {
  candidateFromRemoteClient, categoryForInvoice, matchManualInvoice, rankDonorCandidates,
  type DonorCandidate, type DonorIdentity, type MirrorClientRow, type PastDonationRow,
} from './factpt-mirror-rules';
import { assessInvoice } from './invoice-assessment';
import { addDays, samePerson } from './invoice-safety';
import { db } from './server';

type Movement = { id: string; amount: number; booking_date: string; counterparty_name: string | null; account_id: string; parsed_kind: string };

export type DonationGate = {
  /** False: the "Emitir pela app" option is not offered, and the route refuses. */
  available: boolean;
  /** Null while the feature is simply off: there is nothing for the admin to act on. */
  blockedReason: string | null;
  /** Hand-issued FRs with this amount and date but another name: the admin must rule them out. */
  nearbyManual: string[];
  /** Set while the emission is stopped: the FR is registered now and goes out later. */
  notice?: string | null;
};

const blocked = (blockedReason: string | null): DonationGate => ({ available: false, blockedReason, nearbyManual: [] });

/**
 * Everything that must be true before the app may issue a donation FR. The
 * order matters only for the message: any single failure means no FR.
 */
export async function donationGate(movement: Movement): Promise<DonationGate> {
  if (movement.parsed_kind === 'tpa_close') return blocked('É a soma de pagamentos do site que já têm fatura. Não se emite outra.');
  const year = Number(movement.booking_date.slice(0, 4));
  if (year < lisbonYear()) return blocked(`É um movimento de ${year}. Emita a FR à mão na FACT.pt e associe-a aqui.`);
  const [{ data: account, error: accountError }, { data: settings, error: settingsError }] = await Promise.all([
    db().from('bank_accounts').select('app_donation_fr_from').eq('id', movement.account_id).maybeSingle(),
    db().from('factpt_settings')
      .select('auto_enabled, production_donations_enabled, donations_go_live_at')
      .eq('environment', 'production').maybeSingle(),
  ]);
  // Before the migration the column does not exist: the feature simply stays off.
  if (accountError) return blocked(null);
  if (settingsError) throw settingsError;

  const from = account?.app_donation_fr_from as string | null | undefined;
  if (!from) return blocked(null);
  if (movement.booking_date < from) return blocked('Movimento anterior ao início da emissão pela app. A FR é emitida na FACT.pt.');
  if (!settings?.auto_enabled || !settings.production_donations_enabled || !settings.donations_go_live_at
      || Date.parse(settings.donations_go_live_at) > Date.now()) {
    return blocked('A emissão automática de doações não está ativa na FACT.pt.');
  }

  const freshness = await mirrorFreshness();
  if (!freshness?.fresh) return blocked('A cópia da FACT.pt não está atualizada, por isso não é possível garantir que esta FR não existe.');

  const assessment = await assessInvoice(movement, 'doacao');
  if (assessment.issued || assessment.pending || assessment.ambiguous) {
    return blocked('Já existe uma FR ou um pagamento do site para esta transferência.');
  }

  const taken = await takenInvoiceRefs();
  const invoices = await loadManualInvoices(addDays(movement.booking_date, -2), taken);
  const manual = matchManualInvoice(
    { amount: movement.amount, bookingDate: movement.booking_date, counterpartyName: movement.counterparty_name },
    invoices,
  );
  if (manual?.confidence === 'manual') return blocked(`A ${manual.invoiceRefs[0]} já foi emitida à mão para esta pessoa. Associe-a em vez de emitir outra.`);
  const namedMany = manual?.confidence === 'ambiguous' && invoices.some(invoice =>
    manual.invoiceRefs.includes(invoice.number) && samePerson(movement.counterparty_name, invoice.customer));
  if (namedMany) return blocked('Há várias FRs manuais para esta pessoa com este valor. Associe a certa em vez de emitir outra.');

  return {
    available: true, blockedReason: null, nearbyManual: manual?.invoiceRefs || [],
    notice: await emissionNotice(db(), ['D']),
  };
}

/**
 * A split issues two FRs, so everything is checked three times: the whole
 * amount (one FR may already cover it), the donation and the fee. Both the
 * payer and the member are looked for, because a relative may have paid.
 */
export async function splitGate(
  movement: Movement,
  split?: { donationAmount: number; quotaAmount: number; memberName: string },
): Promise<DonationGate> {
  const whole = await donationGate(movement);
  if (!whole.available) return whole;

  const { data: settings, error } = await db().from('factpt_settings')
    .select('production_quotas_enabled, quotas_go_live_at').eq('environment', 'production').maybeSingle();
  if (error) throw error;
  if (!settings?.production_quotas_enabled || !settings.quotas_go_live_at
      || Date.parse(settings.quotas_go_live_at) > Date.now()) {
    return blocked('A emissão automática de quotas não está ativa na FACT.pt.');
  }
  const notice = await emissionNotice(db(), ['D', 'Q']);
  if (!split) return { ...whole, notice };

  const nearby = new Set<string>(whole.nearbyManual);
  const taken = await takenInvoiceRefs();
  const quotaInvoices = (await loadManualInvoices(addDays(movement.booking_date, -2), taken))
    .filter(invoice => categoryForInvoice(invoice.number) === 'quota');
  const names = [...new Set([movement.counterparty_name, split.memberName].filter((name): name is string => !!name))];
  for (const name of names) {
    const donation = await donationGate({ ...movement, amount: split.donationAmount, counterparty_name: name });
    if (!donation.available) return blocked(`Doação: ${donation.blockedReason || 'a emissão não está disponível.'}`);
    donation.nearbyManual.forEach(ref => nearby.add(ref));

    const quota = { ...movement, amount: split.quotaAmount, counterparty_name: name };
    const assessment = await assessInvoice(quota, 'quota');
    if (assessment.issued || assessment.pending || assessment.ambiguous) {
      return blocked('Quota: já existe uma FR ou um pagamento do site com este valor para esta pessoa.');
    }
    const manual = matchManualInvoice({ amount: quota.amount, bookingDate: quota.booking_date, counterpartyName: name }, quotaInvoices);
    if (manual && quotaInvoices.some(invoice => manual.invoiceRefs.includes(invoice.number) && samePerson(name, invoice.customer))) {
      return blocked(`Quota: a ${manual.invoiceRefs[0]} já foi emitida à mão para esta pessoa.`);
    }
    manual?.invoiceRefs.forEach(ref => nearby.add(ref));
  }
  return { available: true, blockedReason: null, nearbyManual: [...nearby], notice };
}

export type ClientConflict = Pick<DonorIdentity, 'name' | 'email' | 'address' | 'zip' | 'city' | 'country'>;

/**
 * Read only. With no tax number, FACT.pt refuses a second final consumer with
 * the same name. Finding it now lets the admin use the existing details instead
 * of the FR failing after the donation is registered.
 */
export async function clientConflict(donor: Partial<DonorIdentity>): Promise<ClientConflict | null> {
  if (String(donor.nif || '').replace(/\D/g, '')) return null;
  const remote = await factptReadClient().findFinalConsumerConflict({
    name: String(donor.name), email: String(donor.email), address: String(donor.address),
    zip: String(donor.zip), city: String(donor.city), country: String(donor.country).toLowerCase(),
    finalConsumer: true,
  });
  if (!remote) return null;
  return {
    name: remote.name || String(donor.name), email: remote.email || '', address: remote.address || '',
    zip: remote.zip || '', city: remote.city || '', country: (remote.country || '').toUpperCase(),
  };
}

export async function genericClientExists(): Promise<boolean> {
  return !!await factptReadClient().findGenericFinalConsumer();
}

async function takenInvoiceRefs(): Promise<Set<string>> {
  const { data, error } = await db().from('bank_transaction_links').select('target_id').eq('target_type', 'factpt_document');
  if (error) throw error;
  return new Set((data || []).map(link => String(link.target_id)));
}

export type DonorChoices = { candidates: DonorCandidate[]; suggestedKey: string | null };

/**
 * Everyone the bank name may belong to — FACT.pt clients first, then people
 * who donated on the site — for the admin to pick. Read only.
 */
export async function donorCandidates(payer: string | null): Promise<DonorChoices> {
  if (!payer) return { candidates: [], suggestedKey: null };
  const [{ data: donations, error }, { data: mirror, error: mirrorError }] = await Promise.all([
    db().from('donations')
      .select('donor_name, donor_email, donor_nif, donor_address, donor_zip, donor_city, donor_country, created_at')
      .not('donor_name', 'is', null).not('donor_address', 'is', null)
      .order('created_at', { ascending: false }).limit(1000),
    db().from('factpt_remote_documents')
      .select('number, doc_date, client_id, client_name, client_snapshot').not('client_snapshot', 'is', null)
      .order('doc_date', { ascending: false }).limit(2000),
  ]);
  if (error) throw error;
  return rankDonorCandidates(payer, {
    donations: (donations || []) as PastDonationRow[],
    // Without the FACT.pt copy the site donations still help.
    mirror: mirrorError ? [] : (mirror || []) as MirrorClientRow[],
  });
}

/** Read only: the admin looks a client up in FACT.pt by name, email or NIF. */
export async function searchFactptClients(term: string): Promise<DonorCandidate[]> {
  const query = term.trim().slice(0, 80);
  if (query.length < 3) return [];
  const nif = query.replace(/[\s.-]/g, '');
  const client = factptReadClient();
  const found = /^\d{5,15}$/.test(nif) ? await client.findClientsByTin(nif) : await client.findClients(query);
  const seen = new Set<string>();
  return found
    .filter(remote => remote.id && !seen.has(String(remote.id)) && seen.add(String(remote.id)))
    // The account's own anonymous "Consumidor final" is offered by its own button.
    .filter(remote => !(remote.isFinalConsumer && !remote.email?.trim() && !remote.address?.trim()))
    .slice(0, 10)
    .map(remote => candidateFromRemoteClient(remote));
}
