import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';

// Fake data only; mocked fetch. Never calls the live API.
const KEY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const policy = {
  agentPublicKey: KEY, label: 'x', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
  spentXlm: 0, active: true, callsCount: 0, updatedAt: '2025-01-01T00:00:00Z',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
let failProvision = false;

beforeEach(() => {
  failProvision = true;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).endsWith('/api/agent/provision')) {
        if (failProvision) return json({ error: 'Friendbot unavailable' }, 500);
        return json({ publicKey: KEY, balanceXlm: '10', explorerUrl: 'x', policy });
      }
      return json({
        name: 'g', network: 'stellar:testnet', protocol: 'mpp', merchantPublicKey: 'GAZ',
        merchantBalanceXlm: '1', merchantExplorerUrl: 'x', vaultContractId: null,
        stats: { totalCallsSettled: 0, totalSettledXlm: '0', activeAgents: 0 }, receipts: [],
      });
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

const fund = async () => {
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await act(async () => {});
};

it('an error banner has a Dismiss message button; clicking it hides the banner', async () => {
  render(<App />);
  await act(async () => {});
  await fund();
  expect(screen.getByText('Friendbot unavailable')).toBeInTheDocument();
  const dismiss = screen.getByRole('button', { name: 'Dismiss message' });
  expect(dismiss.closest('.banner-dock')).not.toBeNull();
  fireEvent.click(dismiss);
  expect(screen.queryByText('Friendbot unavailable')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Dismiss message' })).not.toBeInTheDocument();
});

it('a new message shows the banner again, even with the same text', async () => {
  render(<App />);
  await act(async () => {});
  await fund();
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss message' }));
  expect(screen.queryByText('Friendbot unavailable')).not.toBeInTheDocument();
  await fund();
  expect(screen.getByText('Friendbot unavailable')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Dismiss message' })).toBeInTheDocument();
});

it('the success banner also has the Dismiss message button, and the banner text stays whole', async () => {
  failProvision = false;
  render(<App />);
  await act(async () => {});
  await fund();
  expect(screen.getByText(/Funded real Stellar Testnet agent/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss message' }));
  expect(screen.queryByText(/Funded real Stellar Testnet agent/)).not.toBeInTheDocument();
});

it('dismissing keeps the primary controls in place (display state only)', async () => {
  render(<App />);
  await act(async () => {});
  await fund();
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss message' }));
  expect(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i })).toBeInTheDocument();
});
