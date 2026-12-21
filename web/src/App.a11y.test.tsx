import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';

const status = {
  name: 'Test Gateway',
  network: 'stellar:testnet',
  protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000.0000000',
  merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/G',
  vaultContractId: null,
  stats: { totalCallsSettled: 0, totalSettledXlm: '0', activeAgents: 0 },
  receipts: [],
};
const agent = {
  id: 'a1',
  publicKey: 'GBZXN7PIRZGNMHGA7MUUUF4GWPY5AYPV6LY4UV2GL6VJGIQRXFDNMADI',
  balanceXlm: '10000',
  policy: { maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2, active: true, spentXlm: 0 },
  explorerUrl: 'https://example.test',
};

function mockFetch(provision: () => Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).includes('/api/agent/provision')
        ? provision()
        : new Response(JSON.stringify(status), { status: 200 })
    )
  );
}

afterEach(() => vi.unstubAllGlobals());

async function provision() {
  render(<App />);
  await act(async () => {});
  await userEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
}

it('announces the success banner as a polite status', async () => {
  mockFetch(() => new Response(JSON.stringify(agent), { status: 200 }));
  await provision();
  const msg = await screen.findByText(/Funded real Stellar Testnet agent/);
  const region = msg.closest('[role="status"]');
  expect(region).not.toBeNull();
  expect(region).toHaveAttribute('aria-live', 'polite');
});

it('announces the error banner as an alert', async () => {
  mockFetch(() => new Response(JSON.stringify({ error: 'Friendbot down' }), { status: 500 }));
  await provision();
  const msg = await screen.findByText('Friendbot down');
  expect(msg.closest('[role="alert"]')).not.toBeNull();
});

it('keeps live regions mounted and empty before any message', async () => {
  mockFetch(() => new Response('{}'));
  render(<App />);
  await act(async () => {});
  expect(document.querySelector('[role="status"][aria-live="polite"]')).toBeEmptyDOMElement();
  expect(document.querySelector('[role="alert"]')).toBeEmptyDOMElement();
});
