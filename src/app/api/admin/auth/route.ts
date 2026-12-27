import { NextResponse } from 'next/server';
import { verifyAdmin } from '../../../../lib/admin-auth';
import { alertMode, recentAccess, verifiedAccessId } from '../../../../lib/admin-access';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(req: Request) {
    const { authorized, user, error } = await verifyAdmin(req);
    if (!authorized || !user) {
        const status = error === 'Forbidden: Not an Admin' ? 403 : 401;
        return NextResponse.json({ authorized: false, error: error || 'Unauthorized' }, { status, headers });
    }

    const account = { id: user.id, email: user.email };
    if (new URL(req.url).searchParams.get('security') !== '1') {
        return NextResponse.json({ authorized: true, user: account }, { headers });
    }

    const token = req.headers.get('authorization')!.trim().split(' ')[1];
    const current = await verifiedAccessId(token, account);
    if (!current) return NextResponse.json({ error: 'Invalid session' }, { status: 401, headers });

    return NextResponse.json({
        authorized: true, user: account,
        security: {
            mfa: current.mfa, required: process.env.ADMIN_REQUIRE_MFA === 'true',
            alerts: alertMode(), history: await recentAccess(account, current.id),
        },
    }, { headers });
}
