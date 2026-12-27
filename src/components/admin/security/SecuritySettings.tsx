'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import { Laptop, Smartphone } from 'lucide-react';
import type { RecentAccess } from '../../../lib/admin-access';
import { authenticators, type Authenticator } from '../../../lib/admin-factors';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { BUTTON, FONT } from '../transaction-style';
import SecurityDialog, { PRIMARY, type SecurityAction } from './SecurityDialog';

type Security = { email: string; alerts: 'enabled' | 'unavailable' | 'local'; history: RecentAccess[] | null; phones: Authenticator[] };

const LINK = 'min-h-11 shrink-0 cursor-pointer font-semibold! text-brand-700 underline-offset-4 hover:underline';

async function readSecurity(): Promise<Security> {
  const { data: { session } } = await supabaseBrowser.auth.getSession();
  if (!session) throw new Error('No session');
  const [response, phones] = await Promise.all([
    fetch('/api/admin/auth?security=1', { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' }),
    authenticators(),
  ]);
  if (!response.ok) throw new Error('Security unavailable');
  const { user, security } = await response.json();
  return { email: user.email, alerts: security.alerts, history: security.history, phones };
}

function whenOf(value: string) {
  const date = new Date(value);
  const today = new Date();
  const daysAgo = Math.round((new Date(today.toDateString()).getTime() - new Date(date.toDateString()).getTime()) / 86_400_000);
  const day = daysAgo === 0 ? 'Hoje' : daysAgo === 1 ? 'Ontem'
    : format(date, date.getFullYear() === today.getFullYear() ? 'd MMM' : 'd MMM yyyy', { locale: pt });
  return `${day}, ${format(date, 'HH:mm')}`;
}

/** Definições: quem consegue entrar no admin e quem entrou. A mesma aparência das Transações. */
export default function SecuritySettings() {
  const [security, setSecurity] = useState<Security | null>(null);
  const [failed, setFailed] = useState(false);
  const [action, setAction] = useState<SecurityAction | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await readSecurity();
      setSecurity(next);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const finish = (text: string) => {
    setAction(null);
    setMessage(text);
    void load();
  };
  const open = (next: SecurityAction) => { setMessage(null); setAction(next); };

  const phones = security?.phones ?? [];
  const history = security?.history;
  const safe = phones.length > 0;

  return (
    <div className={`${FONT} max-w-[860px] text-[15px] leading-[1.45] text-ink tabular-nums`}>
      <h2 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">Definições</h2>

      {failed && (
        <div role="alert" className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold text-red-700">
          Não foi possível carregar a segurança da conta.
          <button type="button" onClick={load} className="min-h-11 cursor-pointer font-semibold! text-brand-700 hover:underline">Tentar outra vez</button>
        </div>
      )}

      {!security ? !failed && <Skeleton /> : (
        <>
          <div className="mt-9 flex flex-wrap items-end gap-x-16 gap-y-7">
            <div>
              <p className="font-medium text-muted">Segurança da conta</p>
              <p className="mt-1 text-[40px] font-bold leading-[1.05] tracking-[-0.045em] sm:text-[52px]">{safe ? 'Protegida' : 'Por proteger'}</p>
            </div>
            <dl className="grid grid-cols-2 gap-x-11 gap-y-5 pb-1 sm:flex sm:flex-wrap">
              <Fact label="Para entrar">{safe ? 'Palavra-passe e código' : 'Só palavra-passe'}</Fact>
              <Fact label="Avisos de acesso">{security.alerts === 'enabled' ? 'Por email' : security.alerts === 'local' ? 'Só no site publicado' : 'Desligados'}</Fact>
            </dl>
          </div>

          <p role="status" className={message ? 'mt-7 font-semibold' : undefined}>{message}</p>

          <Group
            title="Telemóveis"
            note={!safe ? 'Liga um telemóvel para o admin pedir também um código ao entrar.'
              : phones.length === 1 ? 'Liga um segundo telemóvel. Se perderes este, continuas a conseguir entrar.' : undefined}
            action={<button type="button" onClick={() => open({ type: 'add' })} className={phones.length < 2 ? PRIMARY : BUTTON}>{safe ? 'Ligar outro telemóvel' : 'Ligar telemóvel'}</button>}
          >
            {phones.map(phone => (
              <Row key={phone.id} icon={<Smartphone />} title={phone.name} note={`Ligado a ${format(new Date(phone.createdAt), 'd MMM yyyy', { locale: pt })}`}>
                {phones.length > 1 && <button type="button" onClick={() => open({ type: 'remove', phone })} aria-label={`Remover ${phone.name}`} className={LINK}>Remover</button>}
              </Row>
            ))}
          </Group>

          <Group title="Palavra-passe" note={`Conta ${security.email}`} action={<button type="button" onClick={() => open({ type: 'password' })} className={BUTTON}>Mudar</button>} />

          <Group
            title="Acessos recentes"
            note={security.alerts === 'enabled' ? `Cada novo acesso envia um aviso para ${security.email}.` : undefined}
            action={<button type="button" onClick={() => open({ type: 'sessions' })} className={BUTTON}>Terminar as outras sessões</button>}
          >
            {history?.map(access => (
              <Row
                key={access.at} icon={/iPhone|Android/.test(access.device) ? <Smartphone /> : <Laptop />}
                title={access.device || 'Navegador'} pill={access.current ? 'Esta sessão' : undefined}
                note={access.place}
              >
                <span className="shrink-0 text-right">
                  <span className="block">{whenOf(access.at)}</span>
                  {!access.mfa && <span className="block text-sm font-semibold text-amber-800">Só palavra-passe</span>}
                  {access.alert === 'failed' && <span className="block text-sm font-semibold text-red-700">Aviso não enviado</span>}
                </span>
              </Row>
            ))}
            {!history?.length && (
              <li className="py-5 text-muted">{history ? 'Ainda não há acessos registados.' : 'Não foi possível carregar os acessos.'}</li>
            )}
          </Group>
        </>
      )}

      {action && security && <SecurityDialog action={action} phones={phones} onClose={() => setAction(null)} onDone={finish} />}
    </div>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-muted">{label}</dt>
    <dd className="mt-0.5 text-lg font-semibold tracking-[-0.015em]">{children}</dd>
  </div>
);

function Group({ title, note, action, children }: { title: string; note?: string; action: ReactNode; children?: ReactNode }) {
  return (
    <section className="mt-6 border-t border-line pt-6 first-of-type:mt-9">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-[260px]">
          <h3 className="text-lg font-bold tracking-[-0.015em]">{title}</h3>
          {note && <p className="mt-0.5 text-muted [overflow-wrap:anywhere]">{note}</p>}
        </div>
        {action}
      </div>
      {children && <ul className="mt-3">{children}</ul>}
    </section>
  );
}

function Row({ icon, title, note, pill, children }: { icon: ReactNode; title: string; note?: string | null; pill?: string; children?: ReactNode }) {
  return (
    <li className="flex min-h-[68px] items-center gap-4 border-b border-line/70 py-3 last:border-0">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-[9px] border border-line text-ink [&>svg]:size-[18px] [&>svg]:stroke-[1.8]">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-semibold [overflow-wrap:anywhere]">{title}</span>
          {pill && <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-0.5 text-[13px] font-semibold text-brand-700">{pill}</span>}
        </span>
        {note && <span className="block text-sm text-muted">{note}</span>}
      </span>
      {children}
    </li>
  );
}

const Bar = ({ className }: { className: string }) => <span className={`block animate-pulse rounded-md bg-paper motion-reduce:animate-none ${className}`} />;

function Skeleton() {
  return (
    <div role="status" aria-label="A carregar a segurança da conta">
      <Bar className="mt-9 h-4 w-36" />
      <Bar className="mb-14 mt-3 h-12 w-64" />
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="flex items-center gap-4 border-t border-line/70 py-4"><Bar className="size-9" /><Bar className="h-4 w-44" /><Bar className="ml-auto h-4 w-20" /></div>
      ))}
    </div>
  );
}
