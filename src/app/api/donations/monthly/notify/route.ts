import { checkRateLimit } from '../../../../../lib/rate-limit';
import { acceptMonthlyNotification } from '../../../../../lib/reduniq/monthly-donations';
import { supabaseServer } from '../../../../../lib/supabase';

export const runtime = 'nodejs';

/** Avisos da Reduniq. Só se lê o token; o resultado é confirmado junto da Reduniq. */
async function receive(request: Request) {
  if (!supabaseServer) return new Response(null, { status: 503 });
  if (!checkRateLimit(request, { keyPrefix: 'donation-monthly-notify', max: 180, windowMs: 60_000 }).allowed) return new Response(null, { status: 429 });
  const query = new URL(request.url).searchParams;
  let token: unknown = query.get('token') ?? query.get('TOKEN');
  if (!token && request.method === 'POST') {
    const type = request.headers.get('content-type') ?? '';
    if (type.includes('form')) {
      const form = await request.formData().catch(() => null);
      token = form?.get('token') ?? form?.get('TOKEN');
    } else {
      const data = await request.json().catch(() => null);
      token = data?.token ?? data?.payment?.token ?? data?.transaction?.token;
    }
  }
  if (typeof token !== 'string' || !/^[A-Za-z0-9._~-]{12,128}$/.test(token)) return new Response(null, { status: 400 });
  try {
    await acceptMonthlyNotification(supabaseServer, token);
    return new Response(null, { status: 200 });
  } catch (error) {
    console.warn('[donations/monthly] notification failed', error instanceof Error ? error.message : '');
    return new Response(null, { status: 502 });
  }
}

export const GET = receive;
export const POST = receive;
