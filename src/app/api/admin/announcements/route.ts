import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../lib/supabase';
import { verifyAdmin } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-logger';
import {
    announcementRow, announcementSchema, incompleteTranslations, publishProblem,
    type AnnouncementPilgrimage, type AnnouncementProduct,
} from '../../../../lib/app-announcements';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** «Testar no meu telemóvel» dura isto; gasta-se quando o aviso aparece. */
const TEST_MS = 30 * 60_000;
const COLUMNS = 'id, kind, status, theme, important, repeat_mode, texts, photos, signature, button_action, button_target, pilgrimage_slug, product_id, previous_price, audience, platforms, languages, min_version, starts_at, ends_at, created_by, updated_at';

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
/** A migração ainda não correu: tabela ou função que não existe. */
const missing = (error: { code?: string } | null) => Boolean(error && ['42P01', 'PGRST205', '42883', 'PGRST202'].includes(error.code ?? ''));

async function pilgrimages(): Promise<AnnouncementPilgrimage[]> {
    const { data, error } = await supabaseServer!.from('v_pilgrimages_with_occupancy')
        .select('slug, title, start_date, end_date, effective_vacancies, total_vacancies, status, registration_deadline')
        .in('status', ['open', 'waitlist']).gt('start_date', new Date().toISOString()).order('start_date');
    if (error) throw error;
    return (data ?? []).map((row) => ({
        slug: row.slug, title: row.title, startDate: row.start_date, endDate: row.end_date,
        free: Math.max(0, row.effective_vacancies ?? 0), total: row.total_vacancies ?? 0, status: row.status, deadline: row.registration_deadline,
    }));
}

async function products(): Promise<AnnouncementProduct[]> {
    const { data, error } = await supabaseServer!.from('store_products')
        .select('product_id, name, price, currency, image_url, is_physical, stock').eq('is_active', true).order('name');
    if (error) throw error;
    return (data ?? []).map((row) => ({
        id: row.product_id, name: row.name, price: Number(row.price), currency: row.currency || 'EUR', image: row.image_url,
        soldOut: Boolean(row.is_physical) && typeof row.stock === 'number' && row.stock <= 0,
    }));
}

async function guard(req: Request) {
    if (!supabaseServer) return { error: fail('Database Config Error', 500) };
    const result = await verifyAdmin(req);
    if (!result.authorized) return { error: fail(result.error || 'Unauthorized', result.error === 'Forbidden: Not an Admin' ? 403 : 401) };
    return { user: result.user as { id: string; email: string } };
}

export async function GET(req: Request) {
    const access = await guard(req);
    if (access.error) return access.error;
    try {
        const db = supabaseServer!;
        const [list, stats, trips, books] = await Promise.all([
            db.from('app_announcements').select(COLUMNS).order('created_at', { ascending: false }).limit(200),
            db.rpc('app_announcement_stats'),
            pilgrimages(),
            products(),
        ]);
        if (missing(list.error) || missing(stats.error)) {
            return NextResponse.json({ setupRequired: true, announcements: [], pilgrimages: trips, products: books });
        }
        if (list.error) throw list.error;
        if (stats.error) throw stats.error;
        const counts = new Map<string, { seen: number; tapped: number; closed: number }>(
            ((stats.data ?? []) as { announcement_id: string; seen: number; tapped: number; closed: number }[]).map((row) => [row.announcement_id, { seen: Number(row.seen), tapped: Number(row.tapped), closed: Number(row.closed) }]),
        );
        return NextResponse.json({
            setupRequired: false,
            announcements: (list.data ?? []).map((row) => ({ ...row, ...(counts.get(row.id) ?? { seen: 0, tapped: 0, closed: 0 }) })),
            pilgrimages: trips,
            products: books,
        });
    } catch (error) {
        console.error('Announcements GET:', error);
        return fail('Não foi possível carregar os avisos.', 500);
    }
}

export async function POST(req: Request) {
    const access = await guard(req);
    if (access.error) return access.error;
    const { user } = access;
    const db = supabaseServer!;
    const body = await req.json().catch(() => null);
    const id = typeof body?.id === 'string' && UUID.test(body.id) ? body.id : null;
    if (body?.id && !id) return fail('Aviso inválido.');

    try {
        if (body?.action === 'save') {
            const parsed = announcementSchema.safeParse(body.data);
            if (!parsed.success) return fail(parsed.error.issues[0]?.message || 'Faltam dados no aviso.');
            const data = parsed.data;
            const [half] = incompleteTranslations(data);
            if (half) return fail(`Complete a tradução em ${half === 'en' ? 'inglês' : 'espanhol'} ou deixe-a toda vazia.`);
            const publish = body.publish === true;
            if (publish) {
                const problem = publishProblem(data,
                    data.kind === 'pilgrimage' ? (await pilgrimages()).find((item) => item.slug === data.pilgrimageSlug) ?? null : null,
                    data.kind === 'book' ? (await products()).find((item) => item.id === data.productId) ?? null : null);
                if (problem) return fail(problem);
            }
            // Guardar sem publicar não mexe no estado: um aviso no ar continua no ar.
            const row = { ...announcementRow(data), updated_at: new Date().toISOString(), ...(publish ? { status: 'published' } : {}) };
            const query = id
                ? db.from('app_announcements').update(row).eq('id', id)
                : db.from('app_announcements').insert({ ...row, status: publish ? 'published' : 'draft', created_by: user.email });
            const { data: saved, error } = await query.select('id, status').maybeSingle();
            if (error) throw error;
            if (!saved) return fail('Este aviso já não existe.', 404);
            await logAdminAction(user.email, publish ? 'app_announcement_publish' : 'app_announcement_save', { id: saved.id, kind: data.kind, audience: data.audience, title: data.texts.pt.title });
            return NextResponse.json({ id: saved.id, status: saved.status });
        }

        if (!id) return fail('Escolha um aviso.');

        if (body?.action === 'stop') {
            const { data: saved, error } = await db.from('app_announcements')
                .update({ status: 'stopped', updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'published').select('id').maybeSingle();
            if (error) throw error;
            if (!saved) return fail('Este aviso já não está publicado.', 409);
            await logAdminAction(user.email, 'app_announcement_stop', { id });
            return NextResponse.json({ ok: true });
        }

        if (body?.action === 'test') {
            const { data: saved, error } = await db.from('app_announcements')
                .update({ test_user_id: user.id, test_until: new Date(Date.now() + TEST_MS).toISOString() }).eq('id', id).select('id').maybeSingle();
            if (error) throw error;
            if (!saved) return fail('Este aviso já não existe.', 404);
            return NextResponse.json({ ok: true });
        }

        // Só rascunhos: o que já saiu fica, com as contagens.
        if (body?.action === 'delete') {
            const { data: removed, error } = await db.from('app_announcements').delete().eq('id', id).eq('status', 'draft').select('id').maybeSingle();
            if (error) throw error;
            if (!removed) return fail('Só se apagam rascunhos.', 409);
            await logAdminAction(user.email, 'app_announcement_delete', { id });
            return NextResponse.json({ ok: true });
        }

        return fail('Pedido inválido.');
    } catch (error) {
        if (missing(error as { code?: string })) return fail('Falta criar as tabelas dos avisos na base de dados.', 503);
        console.error('Announcements POST:', error);
        return fail('Não foi possível guardar o aviso.', 500);
    }
}
