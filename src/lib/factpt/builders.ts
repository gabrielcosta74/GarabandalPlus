import { getFactPtSourceConfig } from './config';
import { seriesCode } from './series';
import {
  buildFactPtIdentifier,
  decideFactPtDocument,
  FACTPT_DONATION_COMMENT,
  resolveFactPtPaymentType,
} from './rules';
import type {
  FactPtBuiltDocument,
  FactPtDocumentItem,
  FactPtFiscalSnapshot,
} from './types';

function isoDate(value: string): string {
  const date = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('A data de pagamento tem de estar no formato ISO.');
  }
  return date;
}

function documentItems(snapshot: FactPtFiscalSnapshot): FactPtDocumentItem[] {
  return snapshot.lines.map((line) => {
    const documentValues = {
      description: line.description.trim(),
      price: line.unitPriceNet,
      reference: line.reference.trim(),
      taxId: line.taxId,
      quantity: line.quantity,
      ...(line.discount === undefined
        ? {}
        : { discount: line.discount }),
    };

    if (line.productId !== undefined) {
      // Selecting an existing FACT.pt item may override these values for the
      // document. Sending catalogue fields (type/unitId/retention) would turn
      // this into an update and require forceUpdate=true.
      return {
        id: line.productId,
        description: documentValues.description,
        price: documentValues.price,
        taxId: documentValues.taxId,
        quantity: documentValues.quantity,
        ...(line.discount === undefined
          ? {}
          : { discount: line.discount }),
      };
    }

    return {
      ...documentValues,
      retention: line.retention ?? false,
      type: line.type,
      unitId: line.unitId,
    };
  });
}

function documentComments(snapshot: FactPtFiscalSnapshot) {
  if (
    snapshot.sourceType === 'donation'
    || snapshot.sourceType === 'pilgrimage'
  ) {
    return FACTPT_DONATION_COMMENT;
  }
  const comments = snapshot.comments?.trim();
  return comments ? comments.slice(0, 255) : undefined;
}

function normalizedReference(reference?: string) {
  const value = reference?.trim();
  return value ? value.slice(0, 26) : undefined;
}

export function buildFactPtDocument(
  snapshot: FactPtFiscalSnapshot,
  clientId?: string | number,
): FactPtBuiltDocument {
  const decision = decideFactPtDocument(snapshot);
  if (decision.type === 'needs_data') {
    throw new Error(
      `O snapshot fiscal não está pronto para emissão: ${decision.reason}${
        decision.missingFields?.length
          ? ` (${decision.missingFields.join(', ')})`
          : ''
      }.`,
    );
  }

  const sourceConfig = getFactPtSourceConfig(snapshot.sourceType);
  const identifierId = buildFactPtIdentifier(
    snapshot.sourceType,
    snapshot.sourceId,
  );
  const date = isoDate(snapshot.documentDate || snapshot.paidAt);
  const commonDocument = {
    date,
    paymentType: resolveFactPtPaymentType(snapshot.paymentMethod),
    comments: documentComments(snapshot),
    reference: normalizedReference(snapshot.reference),
    download: false as const,
    allowRound: true as const,
    identifierId,
    // FACT.pt fiscal PDFs are always Portuguese. Email locale is separate.
    language: 'pt',
  };

  if (decision.type === 'invoice_receipt') {
    if (clientId === undefined || clientId === '') {
      throw new Error(
        'O ID do cliente FACT.pt é obrigatório para uma Fatura-Recibo.',
      );
    }
    return {
      type: 'invoice_receipt',
      series: seriesCode(sourceConfig.credentialSlot, Number(date.slice(0, 4))),
      credentialSlot: sourceConfig.credentialSlot,
      identifierId,
      payload: {
        client: { id: clientId },
        document: {
          ...commonDocument,
          markPaid: true,
          duePayment: date,
        },
        items: documentItems(snapshot),
      },
    };
  }

  return {
    type: 'simplified_invoice',
    series: seriesCode(sourceConfig.credentialSlot, Number(date.slice(0, 4))),
    credentialSlot: sourceConfig.credentialSlot,
    identifierId,
    payload: {
      document: {
        ...commonDocument,
        paymentTerm: 0,
      },
      items: documentItems(snapshot),
    },
  };
}
