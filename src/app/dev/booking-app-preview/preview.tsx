'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, CreditCard, Landmark, MapPin, ShieldCheck } from 'lucide-react';
import BookingAppInvite from '../../../components/booking/BookingAppInvite';
import BookingOnboardingModal from '../../../components/booking/BookingOnboardingModal';

export default function BookingAppPreview({ initialModalOpen = false }: { initialModalOpen?: boolean }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [demoRun, setDemoRun] = useState(0);
  const [method, setMethod] = useState<'online' | 'transfer'>('online');
  const [demoNotice, setDemoNotice] = useState(false);

  useEffect(() => {
    if (initialModalOpen) setModalOpen(true);
  }, [initialModalOpen]);

  const reopenModal = () => {
    setDemoRun(value => value + 1);
    setModalOpen(true);
  };

  const buttonFocus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80c0fc]';

  return (
    <main className="min-h-screen bg-[#060a14] px-4 py-6 text-white sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white/55">
          Demonstração local com valores ilustrativos. Nenhum pagamento é iniciado nesta página.
        </div>

        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#80c0fc]">A sua inscrição <span className="ml-2 font-mono text-white/40">#EXEMPLO</span></p>
            <h1 className="text-xl font-bold leading-tight tracking-tight sm:text-2xl md:text-[30px]">Peregrinação a Garabandal</h1>
          </div>
          <button type="button" onClick={reopenModal} className={`min-h-10 cursor-pointer rounded-xl border border-white/15 px-4 text-sm font-semibold text-white/70 transition-all hover:border-white/30 hover:bg-white/[0.07] hover:text-white ${buttonFocus}`}>
            Ver convite da app
          </button>
        </header>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section aria-labelledby="demo-payment-title" className="overflow-hidden rounded-3xl bg-[#0d1528]/80 ring-1 ring-white/10">
            <div className="px-5 pb-5 pt-6 text-center sm:px-7">
              <p id="demo-payment-title" className="text-xs font-bold uppercase tracking-[0.16em] text-white/40">Próximo pagamento</p>
              <p className="mt-3 text-5xl font-black tracking-tight">250 €</p>
              <p className="mt-1 text-sm text-white/45">Taxa de inscrição · para confirmar o seu lugar</p>
            </div>

            <div className="space-y-2.5 border-t border-white/[0.07] px-5 py-5 sm:px-7">
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-white/40">Como pagar</p>
              <button type="button" aria-pressed={method === 'online'} onClick={() => { setMethod('online'); setDemoNotice(false); }}
                className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#4ea4f6]/60 hover:bg-[#4ea4f6]/[0.08] ${buttonFocus} ${method === 'online' ? 'border-[#4ea4f6]/70 bg-[#4ea4f6]/[0.1]' : 'border-white/10 bg-white/[0.03]'}`}>
                <span className="flex items-center gap-3">
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${method === 'online' ? 'border-[#4ea4f6]' : 'border-white/30'}`}>{method === 'online' && <span className="h-2.5 w-2.5 rounded-full bg-[#4ea4f6]" />}</span>
                  <CreditCard className="h-5 w-5 text-[#80c0fc]" aria-hidden="true" />
                  <span className="flex-1 font-semibold">Pagar online</span><span className="text-sm text-white/45">Imediato</span>
                </span>
                <span className="mt-3 flex flex-wrap gap-1.5 pl-8 text-xs font-semibold text-white/75">
                  {['Cartão', 'MB WAY', 'Multibanco', 'PIX'].map(item => <span key={item} className="rounded-md bg-white/10 px-2 py-1">{item}</span>)}
                </span>
              </button>
              <button type="button" aria-pressed={method === 'transfer'} onClick={() => { setMethod('transfer'); setDemoNotice(false); }}
                className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#4ea4f6]/60 hover:bg-[#4ea4f6]/[0.08] ${buttonFocus} ${method === 'transfer' ? 'border-[#4ea4f6]/70 bg-[#4ea4f6]/[0.1]' : 'border-white/10 bg-white/[0.03]'}`}>
                <span className="flex items-center gap-3">
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${method === 'transfer' ? 'border-[#4ea4f6]' : 'border-white/30'}`}>{method === 'transfer' && <span className="h-2.5 w-2.5 rounded-full bg-[#4ea4f6]" />}</span>
                  <Landmark className="h-5 w-5 text-[#80c0fc]" aria-hidden="true" />
                  <span className="flex-1 font-semibold">Transferência bancária</span><span className="text-sm text-white/45">1–2 dias</span>
                </span>
                <span className="mt-2 block pl-8 text-sm text-white/45">IBAN + envio de comprovativo</span>
              </button>
            </div>

            <div className="border-t border-white/[0.07] px-5 py-5 sm:px-7">
              <div className="mb-5 flex items-center justify-between gap-3 text-sm"><span className="text-white/50">Total a pagar agora</span><strong className="text-xl">250 €</strong></div>
              <button type="button" onClick={() => setDemoNotice(true)}
                className={`flex min-h-[58px] w-full cursor-pointer items-center justify-center rounded-full bg-white px-4 text-lg font-semibold text-[#0b1220] transition-all hover:bg-[#eef3ff] active:scale-[0.98] ${buttonFocus}`}>
                {method === 'online' ? 'Pagar 250 €' : 'Ver dados do IBAN'}
              </button>
              <p className="mt-3 flex items-center justify-center gap-2 text-center text-xs text-white/40"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> {method === 'online' ? 'Pagamento seguro · escolhes o método a seguir' : 'Validamos o comprovativo em 1–2 dias úteis'}</p>
              {demoNotice && <p role="status" className="mt-4 rounded-xl bg-white/[0.06] p-3 text-sm text-white/75">Esta é só uma demonstração. Na inscrição real, este botão abre o respetivo pagamento.</p>}
            </div>
          </section>

          <section aria-label="Resumo da inscrição" className="rounded-3xl bg-[#0d1528]/80 p-5 ring-1 ring-white/10 sm:p-6">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300"><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Inscrição recebida</p>
            <h2 className="mt-4 text-lg font-bold">Peregrinação a Garabandal</h2>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/50">
              <span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4" aria-hidden="true" /> Novembro de 2026</span>
              <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4" aria-hidden="true" /> Garabandal, Espanha</span>
            </div>
            <div className="mt-6 border-t border-white/10 pt-5">
              <div className="flex justify-between text-sm"><span className="text-white/50">Total da reserva</span><strong>1 250 €</strong></div>
              <div className="mt-3 flex justify-between text-sm"><span className="text-white/50">Pago até agora</span><strong>0 €</strong></div>
              <div className="mt-4 h-2 rounded-full bg-white/10" role="progressbar" aria-valuenow={0} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso dos pagamentos" />
              <p className="mt-3 text-xs text-white/40">As próximas prestações aparecem nesta área depois do primeiro pagamento.</p>
            </div>
          </section>
        </div>

        <div className="mx-auto max-w-3xl pt-2"><BookingAppInvite placement="card" /></div>
      </div>

      <BookingOnboardingModal key={demoRun} isOpen={modalOpen} onClose={() => setModalOpen(false)}
        onShowPayment={() => setModalOpen(false)} bookingId={`local-preview-${demoRun}`} showAppIntro
        bookingCreatedAt={new Date().toISOString()} isNewAccount />
    </main>
  );
}
