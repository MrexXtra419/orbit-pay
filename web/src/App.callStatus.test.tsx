import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
const receipt = {
  status: 'settled', challengeId: 'c', txHash: 'f'.repeat(64), payer: AGENT_KEY, recipient: 'G',
  amount: '0.2500000', asset: 'XLM', network: 'stellar:testnet', ledger: 1, settledAt: 'x',
  explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });

let runMode: 'ok' | 'pending' | 'network' | 'blocked' = 'ok';
let release: (() => void) | null = null;

beforeEach(() => {
  runMode = 'ok';
  release = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/api/agent/provision'))
        return json({ publicKey: AGENT_KEY, balanceXlm: '10000', explorerUrl: 'https://stellar.expert/x', policy });
      if (u.includes('/run')) {
        if (runMode === 'network') throw new TypeError('Failed to fetch');
        if (runMode === 'blocked') return json({ status: 'policy_blocked', reason: 'Per-call cap exceeded', policy });
        if (runMode === 'pending') await new Promise<void>((r) => (release = r));
        return json({ status: 'settled', data: { content: 'hi' }, receipt, policy });
      }
      return json(status);
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

async function fund() {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
  // The call buttons live on the Run tab of the app shell.
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
}

it('call-status goes running -> success and aria-busy is set only while pending', async () => {
  await fund();
  const region = screen.getByTestId('call-status');
  expect(region).toBeEmptyDOMElement();
  runMode = 'pending';
  fireEvent.click(screen.getAllByRole('button', { name: /Run Paid Call/ })[0]);
  const busyBtn = await screen.findByRole('button', { name: /Settling/ });
  expect(busyBtn).toHaveAttribute('aria-busy', 'true');
  expect(region).toHaveTextContent('Running: waiting for the API...');
  await waitFor(() => expect(release).not.toBeNull());
  await act(async () => release!());
  await waitFor(() => expect(region).toHaveTextContent('Done: Live Stellar Market Brief settled 0.2500000 XLM.'));
  expect(document.querySelector('[aria-busy]')).toBeNull();
  expect(screen.getAllByRole('button', { name: /Run Paid Call/ })[0]).not.toHaveAttribute('aria-busy');
});

it('call-status goes running -> plain error when the network drops', async () => {
  await fund();
  runMode = 'network';
  fireEvent.click(screen.getAllByRole('button', { name: /Run Paid Call/ })[0]);
  const region = screen.getByTestId('call-status');
  await waitFor(() => expect(region).toHaveTextContent(/^.?\s*Failed: Could not reach the API server\./));
  expect(document.querySelector('[aria-busy]')).toBeNull();
});

it('a cap-blocked call says blocked and does not repeat the cap line', async () => {
  await fund();
  runMode = 'blocked';
  fireEvent.click(screen.getByRole('button', { name: /Run Audit \/ Test Cap/ }));
  await screen.findByText(/Policy Guard Blocked/);
  const region = screen.getByTestId('call-status');
  expect(region).toHaveTextContent('Blocked: this call stopped at the spending cap.');
  expect(region).not.toHaveTextContent('Blocked by the spending cap');
});
