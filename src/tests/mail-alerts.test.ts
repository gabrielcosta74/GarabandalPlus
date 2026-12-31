import { describe, expect, it } from 'vitest';
import { mailArrivals, mailNotice, type MailNews, type NewMail } from '../lib/admin-dashboard/mail-alerts';
import { isAutomatic } from '../lib/mailbox-imap';

const mail = (uid: number, minute: number, name = `Pessoa ${uid}`): NewMail =>
    ({ uid, name, address: `p${uid}@exemplo.pt`, subject: `Assunto ${uid}`, date: new Date(Date.UTC(2026, 11, 31, 10, minute)).toISOString() });
const news = (minute: number, ...messages: NewMail[]): MailNews =>
    ({ at: new Date(Date.UTC(2026, 11, 31, 10, minute)).toISOString(), unseen: messages.length, messages });

describe('emails novos', () => {
    it('ao abrir o admin, os que já lá estavam não fazem aviso', () => {
        expect(mailArrivals(undefined, news(10, mail(1, 5), mail(2, 9))).arrived).toEqual([]);
    });
    it('avisa uma vez de cada email que chega', () => {
        const start = mailArrivals(undefined, news(10));
        const next = mailArrivals(start.watch, news(11, mail(3, 11)));
        expect(next.arrived.map((m) => m.uid)).toEqual([3]);
        expect(mailArrivals(next.watch, news(12, mail(3, 11))).arrived).toEqual([]);
    });
    it('não avisa quando se volta a marcar um email como não lido', () => {
        const start = mailArrivals(undefined, news(30));
        expect(mailArrivals(start.watch, news(31, mail(1, 5))).arrived).toEqual([]);
        const arrived = mailArrivals(start.watch, news(32, mail(4, 32)));
        const read = mailArrivals(arrived.watch, news(33));
        expect(mailArrivals(read.watch, news(34, mail(4, 32))).arrived).toEqual([]);
    });
    it('um email abre essa mensagem; vários juntam-se num só aviso', () => {
        expect(mailNotice([mail(7, 1, 'Teresa')])).toMatchObject({ title: 'Teresa', detail: 'Assunto 7', href: '/admin/email?uid=7', type: 'email' });
        expect(mailNotice([mail(7, 1, 'Teresa'), mail(8, 1, 'Rui')])).toMatchObject({ title: '2 emails novos', detail: 'Teresa e Rui', href: '/admin/email' });
        expect(mailNotice([mail(7, 1, 'Teresa'), mail(8, 1, 'Rui'), mail(9, 1, 'Ana'), mail(10, 1, 'Ana')]).detail).toBe('Teresa, Rui e mais 1');
    });
});

describe('envios automáticos', () => {
    it('reconhece newsletters, avisos e os emails do próprio site', () => {
        expect(isAutomatic('ola@loja.pt', 'List-Unsubscribe: <mailto:x@loja.pt>\r\n')).toBe(true);
        expect(isAutomatic('ola@loja.pt', 'Precedence: bulk\r\n')).toBe(true);
        expect(isAutomatic('ola@loja.pt', 'Auto-Submitted: auto-replied\r\n')).toBe(true);
        for (const user of ['no-reply', 'noreply', 'mailer-daemon', 'notification']) expect(isAutomatic(`${user}@exemplo.pt`, ''), user).toBe(true);
    });
    it('deixa passar as pessoas', () => {
        expect(isAutomatic('teresa@exemplo.pt', '')).toBe(false);
        expect(isAutomatic('norberto@exemplo.pt', 'Auto-Submitted: no\r\n')).toBe(false);
    });
});
