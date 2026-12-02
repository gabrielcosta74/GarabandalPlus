import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MemberWelcomeSteps } from '../../../components/membership/MemberWelcome';
import { APP_URL, ASSETS_URL } from '../../../lib/config';
import { renderBookingConfirmationEmail, renderMemberReceiptEmail } from '../../../lib/email-renderer';
import { MEMBER_WHATSAPP_INVITE_URL } from '../../../lib/member-whatsapp-invite';
import BookingAppPreview from './preview';

export const metadata: Metadata = {
  title: 'Exemplos de boas-vindas',
  robots: { index: false, follow: false },
};

const previews = [
  { kind: 'member', label: 'Site · Novo membro' },
  { kind: 'booking', label: 'Site · Peregrinação' },
  { kind: 'member-email', label: 'Email · Novo membro' },
  { kind: 'booking-email', label: 'Email · Peregrinação' },
] as const;

export default async function BookingAppPreviewPage({ searchParams }: { searchParams: Promise<{ flow?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound();

  const { flow } = await searchParams;
  if (!flow) return <BookingAppPreview />;
  const current = previews.find(preview => preview.kind === flow);
  if (!current) notFound();

  const email = flow === 'member-email' ? renderMemberReceiptEmail({
    toEmail: 'maria@example.com', memberName: 'Maria', memberNumber: 1234,
    kind: 'new', amount: 25, paymentMethod: 'Cartão', hasDiploma: true,
  }) : flow === 'booking-email' ? renderBookingConfirmationEmail({
    bookingId: 'exemplo', email: 'maria@example.com', pilgrimageName: 'Peregrinação a Garabandal',
    amount: 250, totalAmount: 1250, paymentMethod: 'Cartão', magicLink: '?flow=booking',
  }) : null;
  const emailPreview = email?.html
    .replace('<head>', '<head><base target="_blank">')
    .split(`src="${ASSETS_URL}/`).join('src="/')
    .replace(`href="${APP_URL}/member"`, 'href="/member"');

  return (
    <div className="min-h-screen bg-[#080d17] text-white">
      <nav aria-label="Exemplos de boas-vindas" className="grid grid-cols-2 gap-2 border-b border-white/10 px-4 py-3 sm:flex sm:justify-center">
        {previews.map(({ kind, label }) => (
          <a key={kind} href={`?flow=${kind}`} aria-current={kind === flow ? 'page' : undefined}
            className="flex min-h-11 items-center justify-center rounded-full border border-white/15 px-2 text-center text-xs font-semibold text-slate-200 hover:bg-white/10 aria-[current=page]:border-[#4ea4f6] aria-[current=page]:bg-[#172b44] aria-[current=page]:text-white sm:px-4 sm:text-sm">
            {label}
          </a>
        ))}
      </nav>
      {flow === 'booking' && <BookingAppPreview initialModalOpen />}
      {flow === 'member' && (
        <MemberWelcomeSteps locale="pt" memberPath="/member" rightsPath="/member/direitos-deveres"
          memberNumber={1234} inviteUrl={MEMBER_WHATSAPP_INVITE_URL} source="membership_preview" contained />
      )}
      {email && emailPreview && (
        <main className="mx-auto max-w-3xl px-3 py-5 sm:px-6">
          <h1 className="mb-3 text-sm font-semibold text-slate-200">{email.subject}</h1>
          <iframe title={current.label} srcDoc={emailPreview} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            className="h-[77dvh] w-full rounded-2xl border border-white/15 bg-white" />
        </main>
      )}
    </div>
  );
}
