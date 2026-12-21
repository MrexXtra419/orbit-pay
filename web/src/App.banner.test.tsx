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
  failProvision = false;
  vi.useFakeTimers();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).endsWith('/api/agent/provision')) {
        if (failProvision) return json({ error: 'Friendbot unavailable' }, 500);
        return json({ publicKey: KEY, balanceXlm: '10000', explorerUrl: 'x', policy });
      }
      return json({
        name: 'g', network: 'stellar:testnet', protocol: 'mpp', merchantPublicKey: 'GAZ',
        merchantBalanceXlm: '1', merchantExplorerUrl: 'x', vaultContractId: null,
        stats: { totalCallsSettled: 0, totalSettledXlm: '0', activeAgents: 0 }, receipts: [],
      });
    })
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('the success banner clears itself after 6 seconds', async () => {
  render(<App />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await act(async () => {});
  expect(screen.getByText(/Funded real Stellar Testnet agent/)).toBeInTheDocument();
  await act(async () => {
    vi.advanceTimersByTime(5900);
  });
  expect(screen.getByText(/Funded real Stellar Testnet agent/)).toBeInTheDocument();
  await act(async () => {
    vi.advanceTimersByTime(200);
  });
  expect(screen.queryByText(/Funded real Stellar Testnet agent/)).not.toBeInTheDocument();
});

it('an error banner stays until the next action', async () => {
  failProvision = true;
  render(<App />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await act(async () => {});
  expect(screen.getByText('Friendbot unavailable')).toBeInTheDocument();
  await act(async () => {
    vi.advanceTimersByTime(60000);
  });
  expect(screen.getByText('Friendbot unavailable')).toBeInTheDocument();
});

it('the full funded banner text (3 lines at 360px) is in the status region, untruncated', async () => {
  render(<App />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await act(async () => {});
  const full = 'Funded real Stellar Testnet agent (GAAAAA...AAAAAA) with 10000 XLM via Friendbot.';
  const region = screen.getAllByRole('status').find((el) => el.parentElement?.classList.contains('banner-dock'))!;
  expect(region.textContent).toBe(full);
});
