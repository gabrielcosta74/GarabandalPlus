import { NextResponse } from 'next/server';
import { z } from 'zod';

import { logAdminAudit } from '../../../../../lib/admin-audit';
import { verifyAdmin } from '../../../../../lib/admin-auth';
import { loadByHandPayments, registerByHand, type SeriesPanelData } from '../../../../../lib/factpt/by-hand';
import { SeriesActionError, applySeriesAction, loadSeriesOverview } from '../../../../../lib/factpt/series-store';
import { supabaseServer } from '../../../../../lib/supabase';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { headers: { 'Cache-Control': 'private, no-store, max-age=0' } };
const letter = z.enum(['D', 'Q', 'L']);
const actionSchema = z.union([
  z.object({ action: z.enum(['pause', 'resume']) }).strict(),
  z.object({ action: z.enum(['activate', 'undo']), letters: z.array(letter).min(1).max(3) }).strict(),
  z.object({ action: z.enum(['confirm', 'retry']), letter }).strict(),
  z.object({ action: z.literal('by_hand'), id: z.string().uuid(), number: z.string().trim().min(1).max(40) }).strict(),
]);

async function panelData(db: NonNullable<typeof supabaseServer>): Promise<SeriesPanelData> {
  const overview = await loadSeriesOverview(db);
  return { ...overview, byHand: overview.available ? await loadByHandPayments(db) : [] };
}

export async function GET(request: Request) {
  const { authorized, error } = await verifyAdmin(request);
  if (!authorized) return NextResponse.json({ error: error || 'Unauthorized' }, { status: 401 });
  if (!supabaseServer) return NextResponse.json({ error: 'Database Config Error' }, { status: 500 });
  try {
    return NextResponse.json(await panelData(supabaseServer), NO_STORE);
  } catch (loadError) {
    console.error('FACT.pt series overview failed:', loadError);
    return NextResponse.json({ error: 'Não foi possível ver o estado das séries.' }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const { authorized, user, error } = await verifyAdmin(request);
  if (!authorized || !user?.email) return NextResponse.json({ error: error || 'Unauthorized' }, { status: 401 });
  if (!supabaseServer) return NextResponse.json({ error: 'Database Config Error' }, { status: 500 });

  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
  try {
    if (parsed.data.action === 'by_hand') await registerByHand(supabaseServer, parsed.data.id, parsed.data.number);
    else await applySeriesAction(supabaseServer, parsed.data, user.email);
    await logAdminAudit({ adminEmail: user.email, action: `factpt_series_${parsed.data.action}`, details: parsed.data });
    return NextResponse.json(await panelData(supabaseServer), NO_STORE);
  } catch (actionError) {
    if (actionError instanceof SeriesActionError) {
      return NextResponse.json({ error: actionError.message }, { status: 409 });
    }
    console.error('FACT.pt series action failed:', actionError);
    return NextResponse.json({ error: 'Não foi possível guardar a alteração.' }, { status: 500 });
  }
}
