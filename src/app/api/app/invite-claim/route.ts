import { NextResponse } from 'next/server';
import { claimInviteClick, clientIpFromHeaders, type InvitePlatform } from '../../../../lib/invite-clicks';
import { checkRateLimit } from '../../../../lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * A app acabada de instalar pergunta, uma vez, se este telemóvel tocou num
 * convite (paróquia ou rezar juntos) nas últimas 2 horas. Sem conta: é o 1.º
 * arranque. Devolve só o tipo e o código, que já são públicos no cartaz; a app
 * pede sempre confirmação antes de entrar.
 */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, { keyPrefix: 'invite-claim', max: 10, windowMs: 60_000 });
  if (!limit.allowed) {
    return NextResponse.json({ invite: null }, { headers: { 'Retry-After': String(limit.retryAfterSeconds) }, status: 429 });
  }
  const body = await request.json().catch(() => null) as { platform?: unknown } | null;
  const platform: InvitePlatform | null = body?.platform === 'ios' || body?.platform === 'android' ? body.platform : null;
  const ip = clientIpFromHeaders(request.headers);
  if (!platform || !ip) return NextResponse.json({ invite: null });
  const invite = await claimInviteClick(ip, platform);
  return NextResponse.json(
    { invite: invite ? { code: invite.code, kind: invite.kind } : null },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
