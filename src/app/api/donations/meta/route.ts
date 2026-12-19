import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../lib/supabase';

export const runtime = 'nodejs';
export const revalidate = 0;

export async function GET() {
  if (!supabaseServer) {
    return NextResponse.json({ message: 'Supabase não configurado.' }, { status: 500 });
  }

  const { data: metaRow } = await supabaseServer
    .from('donations_meta')
    .select('goal_eur, raised_eur, created_at')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  // Prova social na app («Já são 209 donativos»): só donativos pagos.
  const { count: donationsCount } = await supabaseServer
    .from('donations')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'succeeded');

  const goal = Number(metaRow?.goal_eur ?? 2500);
  const raised = Number(metaRow?.raised_eur ?? 0);

  // Botão de emergência do pedido de donativo da app: DONATION_PROMPT_ENABLED=false desliga-o.
  const promptEnabled = process.env.DONATION_PROMPT_ENABLED?.trim().toLowerCase() !== 'false';

  return NextResponse.json(
    { goal, raised, promptEnabled, donationsCount: donationsCount ?? null },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}
