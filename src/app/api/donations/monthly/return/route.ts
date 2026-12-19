import { NextResponse } from 'next/server';
import { APP_URL } from '../../../../../lib/config';
import { MONTHLY_PATH } from '../../../../../lib/donation-monthly';
import { monthlyManageUrl, verifyMonthlyToken } from '../../../../../lib/donation-monthly-link';

export const runtime = 'nodejs';

/** Regresso da Reduniq: passa o token para depois do `#` e abre a página do donativo. */
function back(request: Request) {
  const link = verifyMonthlyToken(new URL(request.url).searchParams.get('s'));
  const url = link ? monthlyManageUrl(APP_URL, link.id, link.locale) : `${APP_URL}${MONTHLY_PATH.pt}`;
  return NextResponse.redirect(url, { status: 303, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}

export const GET = back;
export const POST = back;
