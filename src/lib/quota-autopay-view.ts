/** O que o servidor diz aos ecrãs sobre a renovação automática da quota. */
export type QuotaAutopayView =
  /** Pode ligar. `problem`: a última cobrança falhou e a quota ainda está por pagar. */
  | { status: 'available'; problem: 'card_declined' | 'card_expired' | null }
  /** Pedido para desligar feito; a Reduniq ainda não confirmou. */
  | { status: 'stopping' }
  | {
    status: 'active';
    card: { brand: string | null; suffix: string; expires: string | null } | null;
    chargeOn: string | null;
    /** Já com a taxa. */
    amountCents: number;
    /** O dia da cobrança chegou e falta a resposta do banco. */
    confirming: boolean;
    cardExpiresEarly: boolean;
    /** Só se pode trocar de cartão pagando com ele: a partir deste dia, ou já se for `null`. */
    changeFrom: string | null;
  };
