import type { SupabaseClient } from '@supabase/supabase-js';

import { createAdminNotification } from '../admin-notifications';
import { supabaseServer } from '../supabase';
import {
  PREVIOUS_YEAR_PAYMENT, SERIES_LABEL, SERIES_LETTERS, checkIssuedNumber, isFromPreviousYear, lisbonDate, lisbonYear, nextSeriesYear, numberInSeries,
  seriesCode, seriesState, type SeriesRow, type SeriesState,
} from './series';
import type { FactPtEnvironment, FactPtSeriesLetter } from './types';

export const SERIES_COLUMNS = 'letter, year, activated_at, verified_at, first_number, problem_number, problem_at';

/** Before the migration the table does not exist: the panel stays hidden. */
const isMissing = (error: { code?: string } | null) =>
  !!error && ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(String(error.code));

/**
 * Called right after an FR is issued, before its email. The first right number
 * of the year proves the series. A wrong one stops that series at once and keeps
 * the FR away from the customer; returns false in that case.
 */
export async function recordIssuedNumber(
  db: SupabaseClient,
  job: { id: string; environment: FactPtEnvironment; series_code: string },
  number: string,
): Promise<boolean> {
  if (job.environment !== 'production') return true;
  const result = checkIssuedNumber(job.series_code, number);
  if (result === 'unknown') return true;
  const letter = job.series_code.slice(-1) as FactPtSeriesLetter;
  const year = Number(job.series_code.slice(0, 4));

  if (result === 'right') {
    const { error } = await db.from('factpt_series')
      .update({ verified_at: new Date().toISOString(), first_number: number, updated_at: new Date().toISOString() })
      .eq('letter', letter).eq('year', year).is('verified_at', null);
    if (error && !isMissing(error)) throw error;
    return true;
  }

  const now = new Date().toISOString();
  const { error } = await db.from('factpt_series')
    .update({ problem_number: number, problem_at: now, updated_at: now })
    .eq('letter', letter);
  if (error && !isMissing(error)) throw error;
  const { error: documentError } = await db.from('factpt_documents')
    .update({
      status: 'issued',
      last_error_code: 'wrong_series',
      last_error: `Saiu como ${number}, mas devia sair na série ${job.series_code}. O email não foi enviado.`,
      processing_started_at: null,
    })
    .eq('id', job.id);
  if (documentError) throw documentError;
  await createAdminNotification(
    'order',
    'Fatura na série errada',
    `A ${number} devia ter saído na série ${job.series_code}. A emissão dessa série parou. Veja em Faturação.`,
    '/admin/faturacao',
    `factpt-wrong-series-${job.id}`,
  );
  return false;
}

/** One notice before the year ends, one when emission stops and one a day while something is left to do by hand. */
export async function notifySeriesChange(db: SupabaseClient | null = supabaseServer, now: Date = new Date()) {
  const today = lisbonDate(now);
  const year = Number(today.slice(0, 4));
  if (!db || (today.slice(5) > '02-28' && today.slice(5) < '12-30')) return;
  const { data, error } = await db.from('factpt_series').select('letter, year');
  if (error || !data) return;
  const { data: held } = await db.from('factpt_documents').select('id')
    .eq('environment', 'production').eq('status', 'awaiting_approval').eq('last_error_code', PREVIOUS_YEAR_PAYMENT);
  if (held?.length) {
    await createAdminNotification(
      'order',
      held.length === 1 ? 'Uma fatura do ano anterior por fazer à mão' : `${held.length} faturas do ano anterior por fazer à mão`,
      'São pagamentos do ano anterior que ficaram sem fatura. Veja os nomes e os valores em Faturação.',
      '/admin/faturacao',
      `factpt-by-hand-${today}`,
    );
  }
  if (data.some((row) => Number(row.year) < year)) {
    await createAdminNotification(
      'order',
      `Emissão de faturas parada até passar para ${year}`,
      `Mude as séries na FACT.pt e ative ${year} em Faturação. Os pagamentos de ${year} ficam à espera e saem depois.`,
      '/admin/faturacao',
      `factpt-series-stopped-${year}`,
    );
  } else if (today.slice(5) >= '12-30' && data.some((row) => Number(row.year) === year)) {
    await createAdminNotification(
      'order',
      'As faturas param no fim do ano',
      `A emissão para sozinha a 31 de dezembro à meia-noite, até mudar as séries para ${year + 1}.`,
      '/admin/faturacao',
      `factpt-series-reminder-${year}`,
    );
  }
}

export type SeriesView = {
  letter: FactPtSeriesLetter;
  label: string;
  year: number;
  state: SeriesState;
  /** The year it can be switched to today, or null. */
  nextYear: number | null;
  lastNumber: number | null;
  firstNumber: string | null;
  problemNumber: string | null;
  waiting: { count: number; amount: number };
};

export type SeriesOverview = {
  available: boolean;
  today: string;
  pausedAt: string | null;
  pausedBy: string | null;
  series: SeriesView[];
};

export async function loadSeriesOverview(db: SupabaseClient, now: Date = new Date()): Promise<SeriesOverview> {
  const today = lisbonDate(now);
  const year = lisbonYear(now);
  const [series, settings, waiting] = await Promise.all([
    db.from('factpt_series').select(SERIES_COLUMNS),
    db.from('factpt_settings').select('emission_paused_at, emission_paused_by').eq('environment', 'production').maybeSingle(),
    db.from('factpt_documents').select('series_code, amount, payment_confirmed_at').eq('environment', 'production').eq('status', 'pending'),
  ]);
  if (isMissing(series.error) || isMissing(settings.error)) {
    return { available: false, today, pausedAt: null, pausedBy: null, series: [] };
  }
  const failed = series.error || settings.error || waiting.error;
  if (failed) throw failed;

  const rows = (series.data || []) as SeriesRow[];
  const views = await Promise.all(SERIES_LETTERS.flatMap((letter) => {
    const row = rows.find((candidate) => candidate.letter === letter);
    return row ? [viewOf(row)] : [];
  }));

  async function viewOf(row: SeriesRow): Promise<SeriesView> {
    const code = seriesCode(row.letter, row.year);
    const [latest, first] = await Promise.all([
      Promise.all([
        db.from('factpt_documents').select('factpt_number').eq('environment', 'production')
          .like('factpt_number', `%${code}/%`).order('issued_at', { ascending: false }).limit(20),
        db.from('factpt_remote_documents').select('number').eq('doc_type', 'invoicereceipt')
          .like('number', `${code}/%`).order('doc_date', { ascending: false }).limit(60),
      ]),
      row.verified_at ? null : db.from('factpt_documents')
        .select('status, factpt_document_id, email_attempt_count')
        .eq('environment', 'production').eq('series_code', code)
        .or(`status.eq.processing,and(factpt_document_id.not.is.null,issued_at.gte."${row.activated_at}"),and(last_error_code.like.*reconciliation_required,updated_at.gte."${row.activated_at}")`)
        .order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (first?.error) throw first.error;
    const numbers = [
      ...(latest[0].data || []).map((document) => numberInSeries(document.factpt_number)),
      ...(latest[1].data || []).map((document) => numberInSeries(document.number)),
    ].filter((number): number is number => number !== null);
    // Those from an earlier year are listed apart: they will not go out.
    const queued = (waiting.data || []).filter((document) => String(document.series_code).endsWith(row.letter)
      && !isFromPreviousYear(document.payment_confirmed_at, now));
    return {
      letter: row.letter,
      label: SERIES_LABEL[row.letter],
      year: row.year,
      state: seriesState(row, { year, paused: !!settings.data?.emission_paused_at, first: first?.data || null }),
      nextYear: nextSeriesYear(row, today),
      lastNumber: numbers.length ? Math.max(...numbers) : null,
      firstNumber: row.first_number,
      problemNumber: row.problem_number,
      waiting: {
        count: queued.length,
        amount: Math.round(queued.reduce((sum, document) => sum + Number(document.amount || 0), 0) * 100) / 100,
      },
    };
  }

  return {
    available: true,
    today,
    pausedAt: settings.data?.emission_paused_at || null,
    pausedBy: settings.data?.emission_paused_by || null,
    series: views,
  };
}

export class SeriesActionError extends Error {}

export type SeriesAction =
  | { action: 'pause' | 'resume' }
  | { action: 'activate' | 'undo'; letters: FactPtSeriesLetter[] }
  | { action: 'confirm' | 'retry'; letter: FactPtSeriesLetter };

/** Every change names the state it expects, so two admins cannot step on each other. */
export async function applySeriesAction(
  db: SupabaseClient, input: SeriesAction, actor: string, now: Date = new Date(),
): Promise<void> {
  const stamp = now.toISOString();
  if (input.action === 'pause' || input.action === 'resume') {
    const { error } = await db.from('factpt_settings')
      .update(input.action === 'pause'
        ? { emission_paused_at: stamp, emission_paused_by: actor }
        : { emission_paused_at: null, emission_paused_by: null })
      .eq('environment', 'production');
    if (error) throw error;
    return;
  }

  const today = lisbonDate(now);
  const year = lisbonYear(now);
  const letters = 'letters' in input ? [...new Set(input.letters)] : 'letter' in input ? [input.letter] : [];
  const { data, error } = await db.from('factpt_series').select(SERIES_COLUMNS).in('letter', letters);
  if (error) throw error;
  const rows = (data || []) as SeriesRow[];
  if (rows.length !== letters.length) throw new SeriesActionError('Série não encontrada.');

  for (const row of rows) {
    const clean = { problem_number: null, problem_at: null, updated_at: stamp };
    let change: Record<string, unknown>;
    if (input.action === 'activate') {
      const target = nextSeriesYear(row, today);
      if (!target) throw new SeriesActionError(`A série ${seriesCode(row.letter, row.year)} já está ativa.`);
      change = { ...clean, year: target, activated_at: stamp, activated_by: actor, verified_at: null, first_number: null };
    } else if (input.action === 'undo') {
      // Only before the new year starts: afterwards the old series can no longer be used.
      if (row.year !== year + 1) throw new SeriesActionError('Esta mudança já não se pode anular.');
      change = { ...clean, year, activated_at: stamp, activated_by: actor, verified_at: stamp, first_number: null };
    } else if (input.action === 'confirm') {
      if (row.problem_at || row.verified_at) throw new SeriesActionError('Não há nada por confirmar nesta série.');
      change = { ...clean, verified_at: stamp };
    } else {
      if (!row.problem_at && row.verified_at) throw new SeriesActionError('Esta série já está a emitir.');
      change = { ...clean, activated_at: stamp, activated_by: actor, verified_at: null, first_number: null };
    }
    const { data: changed, error: updateError } = await db.from('factpt_series')
      .update(change).eq('letter', row.letter).eq('year', row.year).eq('activated_at', row.activated_at).select('letter');
    if (updateError) throw updateError;
    if (!changed?.length) throw new SeriesActionError('A série foi alterada por outra pessoa. Atualize a página.');
  }
}

/** What to tell an admin about to issue from Contabilidade. Null when it goes out in minutes. */
export async function emissionNotice(
  db: SupabaseClient, letters: FactPtSeriesLetter[], now: Date = new Date(),
): Promise<string | null> {
  const year = lisbonYear(now);
  try {
    const [series, settings] = await Promise.all([
      db.from('factpt_series').select(SERIES_COLUMNS).in('letter', letters),
      db.from('factpt_settings').select('emission_paused_at').eq('environment', 'production').maybeSingle(),
    ]);
    if (series.error || settings.error) return null;
    const states = ((series.data || []) as SeriesRow[]).map((row) =>
      seriesState(row, { year, paused: !!settings.data?.emission_paused_at, first: null }));
    if (states.includes('stopped')) return `A emissão está parada até ativar a série ${year}. A fatura fica na fila e sai depois.`;
    if (states.includes('scheduled')) return `A série já passou para ${year + 1}, por isso esta fatura não sai pela app. Terá de a fazer à mão na FACT.pt.`;
    if (states.includes('paused') || states.includes('wrong')) return 'A emissão está parada. A fatura fica na fila e sai quando for retomada em Faturação, se for ainda este ano.';
  } catch (error) {
    console.error('FACT.pt series notice failed:', error);
  }
  return null;
}
