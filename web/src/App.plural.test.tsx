import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';

// Fake data only; mocked fetch. Never calls the live API.
const mockStatus = (totalCallsSettled: number) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(
        JSON.stringify({
          name: 'g', network: 'stellar:testnet', protocol: 'mpp', merchantPublicKey: 'GAZ',
          merchantBalanceXlm: '1', merchantExplorerUrl: 'x', vaultContractId: null,
          stats: { totalCallsSettled, totalSettledXlm: '1.5000', activeAgents: 0 }, receipts: [],
        }),
        { status: 200 }
      )
    )
  );
afterEach(() => vi.unstubAllGlobals());

it.each([
  [0, '(0 calls)'],
  [1, '(1 call)'],
  [2, '(2 calls)'],
])('the Settled pill for %i calls contains %s', async (n, text) => {
  mockStatus(n);
  render(<App />);
  await act(async () => {});
  const pill = screen.getByText(/Settled:/);
  expect(pill.textContent).toContain(text);
});
