import { useCallback, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/** A pessoa aberta vive no endereço: `/admin/membros/<id>` pode guardar-se e enviar-se. */
export function useOpenMember(base: string): [string | null, (id: string | null) => void] {
  const path = usePathname() || '';
  const last = path.startsWith(`${base}/`) ? path.slice(base.length + 1) : '';
  const openId = /^[0-9a-f-]{36}$/i.test(last) ? last : null;
  const current = useRef(openId);
  const pushed = useRef(false);
  useEffect(() => {
    current.current = openId;
    if (!openId) pushed.current = false;
  }, [openId]);
  const open = useCallback((id: string | null) => {
    if (id === current.current) return;
    // Os filtros da lista ficam no endereço, também com a ficha aberta.
    const next = `${id ? `${base}/${id}` : base}${window.location.search}`;
    if (!id && pushed.current) {
      // O botão de voltar do telemóvel fecha a ficha; fechar aqui faz o mesmo.
      current.current = null;
      pushed.current = false;
      window.history.back();
    } else if (!id || current.current) window.history.replaceState(null, '', next);
    else {
      pushed.current = true;
      window.history.pushState(null, '', next);
    }
    current.current = id;
  }, [base]);
  return [openId, open];
}
