import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  FactPtClient,
  FactPtRateLimiter,
  type FactPtConfig,
} from '../lib/factpt';
import { associateKnownTaxNumber } from '../lib/factpt/processor';
import type { FactPtFiscalSnapshot } from '../lib/factpt/types';

function sandboxConfig(): FactPtConfig {
  return {
    environment: 'sandbox',
    baseUrl: 'http://api.sandbox.fact.pt',
    apiKey: 'secret-key',
    apiVersion: '1.0.0',
    timeoutMs: 1_000,
    series: '2026D',
    credentialSlot: 'D',
  };
}

function clientWithResponses(...responses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>();
  responses.forEach((response) => fetchMock.mockResolvedValueOnce(response));
  return {
    client: new FactPtClient(sandboxConfig(), {
      fetch: fetchMock,
      rateLimiter: new FactPtRateLimiter({ minimumIntervalMs: 0 }),
    }),
    fetchMock,
  };
}

const ok = (data: unknown) => new Response(JSON.stringify({
  AppStatusMsg: 'OK',
  AppResponse: { data },
}), { status: 200 });

describe('FACT.pt legacy final consumers', () => {
  it('reuses one profile without email when address identity matches', async () => {
    const legacy = {
      id: '5587336',
      name: 'Olimpia Margarida Paiva Lopes dos Santos',
      email: '',
      address: 'Travessa Lomas Valentinas 1649',
      zip: '66093-671',
      city: 'Belém - PA, 66093-671',
      country: 'BR',
      isFinalConsumer: true,
    };
    const { client, fetchMock } = clientWithResponses(ok([]), ok([legacy]));

    await expect(client.findOrCreateClient({
      name: 'Olimpia Margarida Paiva Lopes dos Santos',
      email: 'olimpia@example.test',
      address: 'Travessa Lomas Valentinas 1649, Bairro Marco, Belém, Pará',
      zip: '66093-671',
      city: 'Belém',
      country: 'br',
      finalConsumer: true,
    })).resolves.toEqual({
      client: legacy,
      created: false,
      updated: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never reuses a profile whose populated email differs', async () => {
    const conflicting = {
      id: 'legacy-1',
      name: 'Veronica De La Rosa Clark',
      email: 'another-person@example.test',
      address: '1617 Grappenhall Dr',
      zip: '27502',
      city: 'NC',
      country: 'US',
      isFinalConsumer: true,
    };
    const { client } = clientWithResponses(
      ok([]),
      ok([conflicting]),
      ok({ id: 'new-final' }),
    );

    await expect(client.findOrCreateClient({
      name: 'Veronica De La Rosa Clark',
      email: 'veronica@example.test',
      address: '1617 Grappenhall Dr',
      zip: '27502',
      city: 'Apex',
      country: 'US',
      finalConsumer: true,
    })).resolves.toMatchObject({
      client: { id: 'new-final' },
      created: true,
      updated: false,
    });
  });

  it('reconciles a duplicate name only through a strong legacy match', async () => {
    const legacy = {
      id: '5646387',
      name: 'Veronica De La Rosa Clark',
      email: '',
      address: '1617 Grappenhall Dr',
      zip: '27502',
      city: 'NC',
      country: 'US',
      isFinalConsumer: true,
    };
    const duplicate = new Response(JSON.stringify({
      HttpStatusCode: 422,
      AppStatusCode: 405,
      AppStatusMsg: 'ERR',
      AppResponse: {
        errors: { name: 'The final consumer name already exists.' },
      },
    }), { status: 422 });
    const { client } = clientWithResponses(
      ok([]),
      ok([]),
      duplicate,
      ok([legacy]),
    );

    await expect(client.findOrCreateClient({
      name: 'Veronica De La Rosa Clark',
      email: 'veronica@example.test',
      address: '1617 Grappenhall Dr',
      zip: '27502',
      city: 'Apex',
      country: 'US',
      finalConsumer: true,
    })).resolves.toEqual({
      client: legacy,
      created: false,
      updated: false,
    });
  });

  const ana = {
    name: 'Ana Costa', email: 'ana@example.test', address: 'Rua 1', zip: '1000-001',
    city: 'Lisboa', country: 'pt', finalConsumer: true,
  };
  const remote = (values: object) => ({ ...ana, country: 'PT', isFinalConsumer: true, ...values });
  const refused = () => new Response(JSON.stringify({
    HttpStatusCode: 422,
    AppStatusMsg: 'ERR',
    AppResponse: { errors: { name: 'The final consumer name already exists.' } },
  }), { status: 422 });
  const sentNames = (fetchMock: { mock: { calls: unknown[][] } }) => fetchMock.mock.calls
    .flatMap(([, init]) => ((init as RequestInit)?.method === 'POST'
      ? [JSON.parse(String((init as RequestInit).body)).client.name] : []));

  it('registers a namesake apart, with their own details, under the next free number', async () => {
    const others = [
      remote({ id: '1', email: 'outra@example.test' }),
      remote({ id: '2', name: 'Ana Costa (2)', email: 'terceira@example.test' }),
    ];
    const { client, fetchMock } = clientWithResponses(
      ok([]), ok(others), refused(), ok(others), ok({ id: 3 }),
    );
    await expect(client.findOrCreateClient(ana)).resolves.toMatchObject({
      client: { id: '3', name: 'Ana Costa (3)', email: ana.email, address: ana.address },
      created: true,
    });
    expect(sentNames(fetchMock)).toEqual(['Ana Costa', 'Ana Costa (3)']);
  });

  it('recognises the numbered profile the next month, even for a single name', async () => {
    for (const name of ['Ana Costa', 'Ana']) {
      const own = remote({ id: '3', name: `${name} (2)` });
      const { client, fetchMock } = clientWithResponses(ok([own]), ok([]));
      await expect(client.findOrCreateClient({ ...ana, name })).resolves.toMatchObject({
        client: { id: '3' }, created: false,
      });
      expect(sentNames(fetchMock)).toEqual([]);
    }
  });

  it('never takes a numbered profile that belongs to someone else', async () => {
    const other = remote({ id: '2', name: 'Ana Costa (2)', email: 'outra@example.test' });
    const { client } = clientWithResponses(
      ok([]), ok([]), refused(), ok([]), refused(), ok([other]), ok({ id: 9 }),
    );
    await expect(client.findOrCreateClient(ana)).resolves.toMatchObject({
      client: { id: '9', name: 'Ana Costa (3)' }, created: true,
    });
  });

  it('uses the newest profile of the same person when the address changed', async () => {
    const old = [remote({ id: '1', address: 'Rua 8', zip: '8000-001' }), remote({ id: '2', address: 'Rua 9', zip: '9000-001' })];
    const { client, fetchMock } = clientWithResponses(ok(old), ok(old), refused(), ok(old));
    await expect(client.findOrCreateClient(ana)).resolves.toMatchObject({
      client: { id: '2' }, created: false,
    });
    expect(sentNames(fetchMock)).toEqual(['Ana Costa']);
  });

  it('keeps long names inside the FACT.pt limit and stops on any other error', async () => {
    const long = 'A'.repeat(100);
    const first = clientWithResponses(ok([]), ok([]), refused(), ok([]), ok({ id: 5 }));
    await first.client.findOrCreateClient({ ...ana, name: long });
    expect(sentNames(first.fetchMock)[1]).toBe(`${'A'.repeat(96)} (2)`);

    const invalid = new Response(JSON.stringify({
      HttpStatusCode: 422, AppStatusMsg: 'ERR', AppResponse: { errors: { zip: 'Invalid zip.' } },
    }), { status: 422 });
    const second = clientWithResponses(ok([]), ok([]), invalid);
    await expect(second.client.findOrCreateClient(ana)).rejects.toThrow();
    expect(sentNames(second.fetchMock)).toEqual(['Ana Costa']);
  });
});

describe('known tax number', () => {
  const fiscal = {
    sourceType: 'donation',
    customer: { name: 'Ana Costa', email: 'ana@example.test', nif: null, address: 'Rua 1', postalCode: '1000-001', city: 'Lisboa', country: 'PT' },
  } as unknown as FactPtFiscalSnapshot;
  const known = { id: '7', name: 'Ana Costa', email: 'ana@example.test', tin: '123456789', address: 'Rua 1', zip: '1000-001', city: 'Lisboa', country: 'PT' };

  afterEach(() => vi.unstubAllEnvs());

  it('is off by default', async () => {
    const findExistingBillingClient = vi.fn().mockResolvedValue(known);
    await expect(associateKnownTaxNumber(fiscal, { findExistingBillingClient })).resolves.toBe(fiscal);
    expect(findExistingBillingClient).not.toHaveBeenCalled();
  });

  it('uses the known profile only when enabled and the donor wrote no tax number', async () => {
    vi.stubEnv('FACTPT_ASSOCIATE_KNOWN_NIF', 'true');
    const findExistingBillingClient = vi.fn().mockResolvedValue(known);
    await expect(associateKnownTaxNumber(fiscal, { findExistingBillingClient })).resolves.toMatchObject({
      existingClientId: '7', customer: { nif: '123456789' },
    });
    const written = { ...fiscal, customer: { ...fiscal.customer, nif: '987654321' } };
    await expect(associateKnownTaxNumber(written, { findExistingBillingClient })).resolves.toBe(written);
  });
});
