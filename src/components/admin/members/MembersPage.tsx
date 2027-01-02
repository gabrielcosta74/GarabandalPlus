'use client';
import useSWR from 'swr';
import { adminFetch } from '../../../lib/admin-fetch';
import { REMINDER_BATCH, type MemberDetail, type MembersOverview } from '../../../lib/admin-members/model';
import AdminLayout from '../AdminLayout';
import { MembersView } from './MembersView';
import type { RemindResult } from './RemindDialog';
import { useOpenMember } from './useOpenMember';

const LIST = '/admin/membros';
const options = { shouldRetryOnError: false, revalidateOnFocus: true };
const post = <T,>(id: string, body: object) => adminFetch<T>(`/api/admin/members/${id}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

/** A mesma página serve a lista e `/admin/membros/<id>`, que a abre já com a ficha dessa pessoa. */
export function MembersPage() {
  const [openId, open] = useOpenMember(LIST);
  const list = useSWR<MembersOverview>('/api/admin/members', adminFetch, options);
  const card = useSWR<MemberDetail>(openId ? `/api/admin/members/${openId}` : null, adminFetch, options);

  const refresh = async () => { await Promise.all([list.mutate(), card.mutate()]); };

  return (
    <AdminLayout title="Membros" hideHeader tight className="bg-white!">
      <MembersView
        overview={list.data} failed={!!list.error} onRetry={() => void list.mutate()}
        openId={openId} onOpen={open}
        detail={card.data} detailFailed={!!card.error} onRetryDetail={() => void card.mutate()}
        actions={{
          register: async (id, values) => {
            const result = await post<{ year: number; receipt: boolean | null }>(id, { action: 'register_quota', ...values });
            await refresh();
            return `Quota de ${result.year} registada${result.receipt ? ' e recibo enviado' : result.receipt === false && values.sendReceipt ? '. O recibo não saiu, reenvia-o na ficha' : ''}`;
          },
          create: async (values) => {
            const made = await adminFetch<{ id: string; temporaryPassword: string | null }>('/api/admin/members', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
            });
            await list.mutate();
            return made;
          },
          act: async (action, id, reason) => {
            if (action === 'delete') {
              await adminFetch(`/api/admin/members/${id}`, { method: 'DELETE' });
              await list.mutate();
              return 'Ficha apagada';
            }
            if (action === 'autopay') {
              const { stopping } = await adminFetch<{ stopping: boolean }>(`/api/admin/members/${id}/autopay`, { method: 'DELETE' });
              await refresh();
              return stopping ? 'A desligar. Falta a Reduniq confirmar' : 'Renovação automática desligada';
            }
            const call = { receipt: 'resend_receipt', diploma: 'resend_diploma', end: 'end', restore: 'restore' }[action];
            await post(id, { action: call, reason });
            await refresh();
            return { receipt: 'Recibo enviado', diploma: 'Diploma enviado', end: 'Adesão terminada', restore: 'Adesão reposta' }[action];
          },
          addNote: async (id, text) => { await post(id, { action: 'add_note', text }); await refresh(); },
          removeNote: async (id, noteId) => { await post(id, { action: 'remove_note', noteId }); await refresh(); },
          previewReminder: (id) => adminFetch(`/api/admin/members/reminders?id=${id}`),
          remind: async (ids, onProgress) => {
            const results: RemindResult[] = [];
            try {
              for (let at = 0; at < ids.length; at += REMINDER_BATCH) {
                const batch = await adminFetch<{ results: RemindResult[] }>('/api/admin/members/reminders', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: ids.slice(at, at + REMINDER_BATCH) }),
                });
                results.push(...batch.results);
                onProgress(results.length);
              }
            } finally {
              await refresh();
            }
            return results;
          },
          save: async (id, changes) => {
            await adminFetch(`/api/admin/members/${id}`, {
              method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
            });
            await refresh();
          },
        }}
      />
    </AdminLayout>
  );
}
