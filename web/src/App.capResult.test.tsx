import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';

// Fake data only: Testnet, fake keys. Never calls the live API.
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
let blockedSpent = 0; // spent reported by the server in the blocked response
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const receipt = {
  status: 'settled', challengeId: 'c', txHash: 'f'.repeat(64), payer: AGENT_KEY, recipient: 'G',
  amount: '0.2500000', asset: 'XLM', network: 'stellar:testnet', ledger: 1, settledAt: 'x',
  explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
};

beforeEach(() => {
  blockedSpent = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith('/api/agent/provision'))
        return json({ publicKey: AGENT_KEY, balanceXlm: '10000', explorerUrl: 'https://stellar.expert/x', policy });
      if (u.includes('/run')) {
        const body = JSON.parse(String(init?.body));
        if (body.endpoint === '/api/ai/deep-audit')
          return json({ status: 'policy_blocked', reason: 'Per-call cap exceeded', policy: { ...policy, spentXlm: blockedSpent } });
        return json({ status: 'settled', data: { content: 'hi' }, receipt, policy });
      }
      return json(status);
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

it('blocked 0.80 XLM call shows the cap result line, a settled call clears it', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
  // The call buttons live on the Run tab of the app shell.
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  const region = screen.getByTestId('cap-result');
  expect(region).toHaveAttribute('role', 'status');
  expect(region).toHaveAttribute('aria-live', 'polite');
  expect(region).toBeEmptyDOMElement();

  fireEvent.click(screen.getByRole('button', { name: /Run Audit \/ Test Cap/ }));
  await screen.findByText(/Policy Guard Blocked/);
  expect(region).toHaveTextContent(
    'Blocked by the spending cap: Per-call cap exceeded. 0.00 XLM spent by this call.'
  );

  fireEvent.click(screen.getAllByRole('button', { name: /Run Paid Call/ })[0]);
  await screen.findByText(/settled 0.2500000 XLM/);
  expect(region).toBeEmptyDOMElement();
});

it('the spent amount in the cap result line is the real before/after difference (regression: not hardcoded)', async () => {
  blockedSpent = 0.05;
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
  // The call buttons live on the Run tab of the app shell.
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  fireEvent.click(screen.getByRole('button', { name: /Run Audit \/ Test Cap/ }));
  await screen.findByText(/Policy Guard Blocked/);
  expect(screen.getByTestId('cap-result')).toHaveTextContent(
    'Blocked by the spending cap: Per-call cap exceeded. 0.05 XLM spent by this call.'
  );
});
