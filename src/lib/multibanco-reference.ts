export type MultibancoReference = { entity: string; reference: string; amount: number | null; until: string | null };

/** `transaction.extraData` da Reduniq, só quando traz uma referência Multibanco para pagar. */
export function multibancoReference(extraData: unknown): MultibancoReference | null {
  if (!Array.isArray(extraData)) return null;
  const value = (name: string) => String(extraData.find((item) => item?.name === name)?.value ?? '').trim();
  const entity = value('entity');
  const reference = value('reference').replace(/\s/g, '');
  if (!/^\d{5}$/.test(entity) || !/^\d{9}$/.test(reference)) return null;
  const cents = value('amountValue');
  return {
    entity,
    reference: reference.replace(/(\d{3})(?=\d)/g, '$1\u00a0'),
    amount: /^\d+$/.test(cents) ? Number(cents) / 100 : null,
    until: value('expireDate').match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null,
  };
}
