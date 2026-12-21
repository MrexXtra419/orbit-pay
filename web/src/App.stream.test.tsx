import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';

// Fake data only: Testnet, fake keys, mocked fetch. Never calls the live API.
const AGENT_KEY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const status = {
  name: 'Test Gateway', network: 'stellar:testnet', protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000.0000000', merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/G',
  vaultContractId: null, stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 }, receipts: [],
};
const policy = {
  agentPublicKey: AGENT_KEY, label: 'x', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
  spentXlm: 0, active: true, callsCount: 0, updatedAt: '2025-01-01T00:00:00Z',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const hash = (n: number) => String(n).repeat(64).slice(0, 64);

let runs = 0;
beforeEach(() => {
  runs = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/api/agent/provision'))
        return json({ publicKey: AGENT_KEY, balanceXlm: '10000', explorerUrl: 'https://stellar.expert/x', policy });
      if (u.includes('/run')) {
        runs += 1;
        return json({
          status: 'settled',
          data: { content: `stream text ${runs}` },
          wireTrace: [{ step: `1. run ${runs}`, status: 402, detail: {} }],
          receipt: {
            status: 'settled', challengeId: 'c', txHash: hash(runs), payer: AGENT_KEY, recipient: 'G',
            amount: '0.1000000', asset: 'XLM', network: 'stellar:testnet', ledger: 100 + runs, settledAt: 'x',
            explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
          },
          policy,
        });
      }
      return json(status);
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

it('a full 3-chunk stream ends with the stream details collapsed; the summary opens it', async () => {
  const { container } = render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  fireEvent.click(screen.getByRole('button', { name: /Start Live Stream/ }));
  await waitFor(
    () => expect(container.querySelector('details.stream-box summary')).toHaveTextContent(/3 of 3 chunks settled/),
    { timeout: 8000 },
  );
  const box = container.querySelector('details.stream-box') as HTMLDetailsElement;
  expect(box.open).toBe(false);
  fireEvent.click(box.querySelector('summary') as HTMLElement);
  expect(box.open).toBe(true);
  expect(screen.getAllByText(/stream text \d/).length).toBeGreaterThanOrEqual(3);
}, 15000);
