import { NextResponse } from 'next/server';
import { verifyAdmin } from '../../../../lib/auth-utils';
import { supabaseServer } from '../../../../lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (process.env.NODE_ENV !== 'development') {
    return new Response(null, { status: 404 });
  }

  try {
    await verifyAdmin();
  } catch {
    return new Response(null, { status: 403 });
  }

  if (!supabaseServer) return new Response(null, { status: 500 });

  const { id } = await params;
  const { data: booking, error } = await supabaseServer
    .from('bookings')
    .select('view_token')
    .eq('id', id)
    .single();

  if (error || !booking?.view_token) return new Response(null, { status: 404 });

  const destination = new URL(`/peregrinacoes/inscricao/${id}`, request.url);
  destination.searchParams.set('viewToken', booking.view_token);
  destination.searchParams.set('previewAppIntro', '1');
  const response = NextResponse.redirect(destination, 302);
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
