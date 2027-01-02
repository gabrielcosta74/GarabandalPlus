import { NextResponse } from 'next/server';
import { randomInt, randomUUID } from 'node:crypto';
import { verifyAdmin } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-logger';
import { INTERNAL_EMAIL_SUFFIX } from '../../../../lib/admin-members/model';
import { loadOverview } from '../../../../lib/admin-members/server';
import { resolveCountryCode } from '../../../../lib/country-utils';
import { sendWelcomeEmail } from '../../../../lib/email';
import { supabaseServer } from '../../../../lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const password = () => {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  return `Membro.${Array.from({ length: 10 }, () => letters[randomInt(letters.length)]).join('')}!`;
};

/** Todas as fichas, já com a situação da quota deste ano. */
export async function GET(req: Request) {
  const { authorized, error } = await verifyAdmin(req);
  if (!authorized) return reply({ error: error || 'Unauthorized' }, 401);
  if (!supabaseServer) return reply({ error: 'Serviço indisponível.' }, 503);
  try {
    return reply(await loadOverview(supabaseServer));
  } catch (problem) {
    console.error('[admin/members] list', problem);
    return reply({ error: 'Não foi possível carregar os membros.' }, 503);
  }
}

/** Cria a ficha. Só passa a membro, com número, quando se regista a primeira quota. */
export async function POST(req: Request) {
  const { authorized, user, error } = await verifyAdmin(req);
  if (!authorized || !user) return reply({ error: error || 'Unauthorized' }, 401);
  if (!supabaseServer) return reply({ error: 'Serviço indisponível.' }, 503);
  const db = supabaseServer;
  try {
    const body = await req.json();
    const text = (key: string) => (typeof body[key] === 'string' ? body[key].trim().slice(0, 300) : '');
    const nome = text('nome');
    const telefone = text('telefone');
    const country = resolveCountryCode(text('country'));
    const given = text('email').toLowerCase();
    if (!nome) return reply({ error: 'Escreve o nome.' }, 400);
    if (!country) return reply({ error: 'Escolhe o país.' }, 400);
    if (!given && !telefone) return reply({ error: 'Escreve um telefone ou um email, para se poder falar com a pessoa.' }, 400);
    if (given && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(given)) return reply({ error: 'Escreve um email válido.' }, 400);

    const existing = given
      ? await db.from('membros').select('id').ilike('email', given.replace(/[%_\\]/g, '\\$&')).limit(1)
      : { data: [], error: null };
    if (existing.error) throw existing.error;
    if (existing.data?.length) return reply({ error: 'Já existe uma ficha com este email.' }, 409);

    let id: string = randomUUID();
    let temporaryPassword: string | null = null;
    if (given) {
      temporaryPassword = password();
      const created = await db.auth.admin.createUser({
        email: given, password: temporaryPassword, email_confirm: true, user_metadata: { nome },
      });
      if (created.error) {
        if (created.error.status === 422 || /already/i.test(created.error.message)) {
          return reply({ error: 'Este email já tem conta no site.' }, 409);
        }
        throw created.error;
      }
      id = created.data.user!.id;
    }
    // Quem não tem email fica com um interno, que nunca recebe nada.
    const email = given || `membro.${id}${INTERNAL_EMAIL_SUFFIX}`;
    const { error: failed } = await db.from('membros').upsert({
      id, email, nome, telefone, country, data_adesao: new Date().toISOString().slice(0, 10),
      is_membro: false, estado_quota: 'pendente', proxima_quota: null, numero_socio: null,
    });
    if (failed) {
      if (given) await db.auth.admin.deleteUser(id).catch(() => undefined);
      throw failed;
    }
    await logAdminAction(user.email, 'CREATE_MEMBER', { member_id: id }, id);
    if (given) await sendWelcomeEmail({ name: nome, email: given }).catch((problem) => console.error('[admin/members] welcome', problem));
    return reply({ id, temporaryPassword });
  } catch (problem) {
    console.error('[admin/members] create', problem);
    return reply({ error: 'Não foi possível criar a ficha. Tenta outra vez.' }, 500);
  }
}
