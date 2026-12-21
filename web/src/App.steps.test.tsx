import { render, screen, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';

// Fake data only: Testnet, fake keys. Never calls the live API.
const AGENT_KEY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const status = {
  name: 'Test Gateway',
  network: 'stellar:testnet',
  protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000.0000000',
  merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/G',
  vaultContractId: 'CFAKEVAULTCONTRACTID0000000000000000000000000000000000000',
  stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 },
  receipts: [],
};
const policy = {
  agentPublicKey: AGENT_KEY, label: 'x', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
  spentXlm: 0, active: true, callsCount: 0, updatedAt: '2025-01-01T00:00:00Z',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const receipt = {
  status: 'settled', challengeId: 'c', txHash: 'f'.repeat(64), payer: AGENT_KEY, recipient: 'G',
  amount: '0.2500000', asset: 'XLM', network: 'stellar:testnet', ledger: 1, settledAt: 'x',
  explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
};

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith('/api/agent/provision'))
        return json({ publicKey: AGENT_KEY, balanceXlm: '10000', explorerUrl: 'https://stellar.expert/x', policy });
      if (u.includes('/run')) {
        const body = JSON.parse(String(init?.body));
        if (body.endpoint === '/api/ai/deep-audit')
          return json({ status: 'policy_blocked', reason: 'over cap', policy });
        return json({ status: 'settled', data: { content: 'hi' }, receipt, policy });
      }
      return json(status);
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

const steps = () => within(screen.getByRole('list', { name: /try it/i })).getAllByRole('listitem');
const current = () => steps().findIndex((li) => li.hasAttribute('aria-current'));
const ticked = (i: number) => within(steps()[i]).queryByText('done') !== null;

it('header has explainer, Testnet badge and all old pills', async () => {
  render(<App />);
  expect(screen.getByText(/lets an AI agent pay for API calls with tiny Stellar Testnet payments/)).toBeInTheDocument();
  expect(screen.getByText('Testnet: no real money')).toBeInTheDocument();
  expect(screen.getByText(/Network:/)).toBeInTheDocument();
  expect(screen.getByText('stellar:testnet')).toBeInTheDocument();
  expect(screen.getByText(/Merchant:/)).toBeInTheDocument();
  expect(await screen.findByText(/Settled:/)).toBeInTheDocument();
  expect(await screen.findByText(/Soroban Vault:/)).toBeInTheDocument();
});

it('steps follow real state: empty -> fund -> paid call -> cap blocked', async () => {
  render(<App />);
  expect(current()).toBe(0);
  expect([0, 1, 2, 3].some(ticked)).toBe(false);

  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
  expect(ticked(0)).toBe(true);
  expect(current()).toBe(1);

  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  fireEvent.click(screen.getAllByRole('button', { name: /Run Paid Call/ })[0]);
  await screen.findByText(/settled 0.2500000 XLM/);
  fireEvent.click(screen.getByRole('button', { name: 'Home' }));
  expect(ticked(1)).toBe(true);
  expect(current()).toBe(2);
  expect(ticked(2)).toBe(false);

  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  fireEvent.click(screen.getByRole('button', { name: /Run Audit \/ Test Cap/ }));
  await screen.findByText(/Policy Guard Blocked/);
  fireEvent.click(screen.getByRole('button', { name: 'Home' }));
  expect(ticked(2)).toBe(true);
  expect(current()).toBe(3);
  expect(ticked(3)).toBe(false);
  expect(document.querySelectorAll('.try-steps [aria-current]')).toHaveLength(1);
});
