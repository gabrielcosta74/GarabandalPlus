'use client';
import { useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import type { MemberRow } from '../../../lib/admin-members/model';
import type { CardAction } from './MemberCard';
import { Dialog } from './Dialog';
import s from './members.module.css';

const COPY: Record<CardAction, (row: MemberRow) => { title: string; text: string; button: string; danger?: boolean }> = {
  receipt: (row) => ({ title: 'Reenviar o recibo?', text: `O recibo da última quota vai para ${row.email}.`, button: 'Enviar' }),
  diploma: (row) => ({ title: 'Enviar o diploma?', text: `O diploma vai em PDF para ${row.email}.`, button: 'Enviar' }),
  end: () => ({
    title: 'Terminar a adesão?', button: 'Terminar adesão', danger: true,
    text: 'Perde já o acesso de membro. Os pagamentos e o número ficam guardados, e a adesão pode ser reposta. Não recebe nenhum email.',
  }),
  restore: () => ({ title: 'Repor a adesão?', text: 'A última quota ainda está válida. Volta a ter acesso de membro.', button: 'Repor' }),
  autopay: () => ({ title: 'Desligar a renovação automática?', text: 'O cartão deixa de ser cobrado. Só a própria pessoa a pode voltar a ligar.', button: 'Desligar' }),
  delete: () => ({ title: 'Apagar a ficha?', text: 'Nunca foi membro nem pagou nada. A ficha é apagada para sempre.', button: 'Apagar', danger: true }),
};

export function Confirm({ asked, onClose, onConfirm }: {
  asked: { action: CardAction; row: MemberRow } | null;
  onClose: () => void;
  onConfirm: (action: CardAction, row: MemberRow, reason: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const copy = asked && COPY[asked.action](asked.row);
  const close = () => { setError(''); setReason(''); onClose(); };
  return (
    <Dialog open={!!asked} onClose={close} title={copy?.title || ''} hint={asked?.row.name} busy={busy}>
      {asked && copy && (
        <form className={s.form} onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          setError('');
          try {
            await onConfirm(asked.action, asked.row, reason);
            close();
          } catch (problem) {
            setError(problem instanceof Error ? problem.message : 'Não foi possível concluir.');
          } finally {
            setBusy(false);
          }
        }}>
          <p>{copy.text}</p>
          {asked.action === 'end' && (
            <label>Motivo, se quiseres guardar
              <input className={s.field} value={reason} maxLength={200} onChange={(event) => setReason(event.target.value)} />
            </label>
          )}
          {error && <p role="alert" className={s.problem}>{error}</p>}
          <div className={s.buttons}>
            <button type="submit" className={`${s.pill} ${copy.danger ? s.red : s.solid}`} disabled={busy}>
              {busy && <LoaderCircle size={18} className={s.spin} />}{copy.button}
            </button>
            <button type="button" className={s.pill} disabled={busy} onClick={close}>Cancelar</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
